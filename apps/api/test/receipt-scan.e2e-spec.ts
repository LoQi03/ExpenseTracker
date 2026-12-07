import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { DeepSeekClient, DeepSeekError, type ReceiptImage } from '../src/modules/receipt-scan/deepseek.client.js';
import { RECEIPT_SCAN_OPTIONS, type ReceiptScanOptions } from '../src/modules/receipt-scan/receipt-scan.service.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { setupApp } from '../src/setup-app.js';
import { login } from './test-app.js';

const SECRET_KEY = 'sk-test-NEVER-LEAK-0123456789abcdef';

/** Hamis DeepSeek kliens: a teszt adja meg, mit válaszoljon. */
class FakeDeepSeekClient {
  calls: ReceiptImage[] = [];
  reply: (signal: AbortSignal) => Promise<string> = async () => '{}';
  readReceipt(image: ReceiptImage, signal: AbortSignal): Promise<string> {
    this.calls.push(image);
    return this.reply(signal);
  }
}

/** A test-app.ts mintájára, de cserélhető DeepSeek klienssel és korlátokkal. */
async function createScanApp(opts: { apiKey?: string; fake?: FakeDeepSeekClient; options?: ReceiptScanOptions }) {
  const base = process.env.MONGODB_TEST_URI ?? 'mongodb://localhost:27017/?replicaSet=rs0';
  const url = new URL(base);
  url.pathname = `/expensetracker_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  process.env.MONGODB_URI = url.toString();
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
  process.env.COOKIE_SECURE = 'false';
  process.env.NODE_ENV = 'test';
  if (opts.apiKey) process.env.DEEPSEEK_API_KEY = opts.apiKey;
  else delete process.env.DEEPSEEK_API_KEY;

  let builder = Test.createTestingModule({ imports: [AppModule] });
  if (opts.fake) builder = builder.overrideProvider(DeepSeekClient).useValue(opts.fake);
  if (opts.options) builder = builder.overrideProvider(RECEIPT_SCAN_OPTIONS).useValue(opts.options);
  const moduleRef = await builder.compile();
  const app = setupApp(moduleRef.createNestApplication({ logger: process.env.E2E_LOG ? ['error'] : false }));
  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  await connection.syncIndexes();
  return {
    app,
    connection,
    users: app.get(UsersService),
    close: async () => {
      await connection.dropDatabase();
      await app.close();
      delete process.env.DEEPSEEK_API_KEY;
    },
  };
}

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(32)]);

const goodReply = [
  'Íme a blokk:',
  '```json',
  JSON.stringify({
    store: 'SPAR',
    date: '2026-12-05',
    totalHuf: '1 798 Ft',
    items: [
      { name: 'TEJ 2,8% 1L', quantity: 2, totalHuf: 798 },
      { name: 'Kenyér', quantity: '1', totalHuf: 1000.4 },
      { name: '', quantity: 1, totalHuf: 5 },
      { name: 'Kedvezmény', quantity: 1, totalHuf: -100 },
    ],
  }),
  '```',
].join('\n');

describe('Blokk beolvasás (e2e)', () => {
  const fake = new FakeDeepSeekClient();
  let app: INestApplication;
  let connection: Connection;
  let close: () => Promise<void>;
  let tokens: Record<'mate' | 'dora' | 'anna', string>;
  /** Minden válasz szövege és fejléce: a végén egyikben sem lehet a kulcs (INV-6). */
  const seen: string[] = [];

  beforeAll(async () => {
    const t = await createScanApp({
      apiKey: SECRET_KEY,
      fake,
      options: { timeoutMs: 300, dailyPerUser: 100, monthlyLimit: 100 },
    });
    app = t.app;
    connection = t.connection;
    close = t.close;
    for (const [name, email] of [
      ['Nagy Máté', 'mate@pelda.hu'],
      ['Hajdu Dóra', 'dora@pelda.hu'],
      ['Kiss Anna', 'anna@pelda.hu'],
    ] as const) {
      await t.users.create({ name, email, password: 'Titkos123' });
    }
    tokens = {
      mate: (await login(app, 'mate@pelda.hu', 'Titkos123')).token,
      dora: (await login(app, 'dora@pelda.hu', 'Titkos123')).token,
      anna: (await login(app, 'anna@pelda.hu', 'Titkos123')).token,
    };
  });
  afterAll(() => close());

  const upload = async (token: string | null, file?: { buf: Buffer; name: string; type: string }, expected?: number) => {
    let req = request(app.getHttpServer()).post('/api/v1/receipt-scans');
    if (token) req = req.set('Authorization', `Bearer ${token}`);
    if (file) req = req.attach('image', file.buf, { filename: file.name, contentType: file.type });
    const res = await req;
    seen.push(res.text, JSON.stringify(res.headers));
    if (expected) expect(res.status).toBe(expected);
    return res;
  };
  const jpg = { buf: jpeg, name: 'blokk.jpg', type: 'image/jpeg' };

  it('requires login', async () => {
    await upload(null, jpg, 401);
  });

  it('returns a validated suggestion and stores no image', async () => {
    fake.calls = [];
    fake.reply = async () => goodReply;
    const res = await upload(tokens.mate, jpg, 200);
    expect(res.body).toEqual({
      store: 'SPAR',
      date: '2026-12-05',
      totalHuf: 1798,
      items: [
        { name: 'TEJ 2,8% 1L', quantity: 2, totalHuf: 798, discountHuf: 0 },
        { name: 'Kenyér', quantity: 1, totalHuf: 1000, discountHuf: 0 },
      ],
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]!.mimeType).toBe('image/jpeg');
    // Csak a számlálók vannak az adatbázisban, a kép nincs.
    const docs = await connection.collection('receiptScanUsage').find().toArray();
    expect(docs.every((d) => !('image' in d) && typeof d['count'] === 'number')).toBe(true);
  });

  it('detects PNG and WebP by their bytes', async () => {
    fake.calls = [];
    fake.reply = async () => '{"store":"","date":null,"totalHuf":null,"items":[]}';
    await upload(tokens.mate, { buf: png, name: 'a.bin', type: 'application/octet-stream' }, 200);
    await upload(tokens.mate, { buf: webp, name: 'b.bin', type: 'application/octet-stream' }, 200);
    expect(fake.calls.map((c) => c.mimeType)).toEqual(['image/png', 'image/webp']);
  });

  it('rejects other file types with 415 even if the mimetype lies', async () => {
    fake.calls = [];
    const res = await upload(tokens.mate, { buf: Buffer.from('GIF89a hello'), name: 'x.jpg', type: 'image/jpeg' }, 415);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body.title).toBe('Csak JPEG, PNG vagy WebP kép tölthető fel');
    expect(fake.calls).toHaveLength(0);
  });

  it('rejects a missing image with 400 and a too large one with 413', async () => {
    await upload(tokens.mate, undefined, 400);
    const big = Buffer.concat([jpeg, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await upload(tokens.mate, { buf: big, name: 'nagy.jpg', type: 'image/jpeg' }, 413);
    expect(res.body.title).toBe('A kép legfeljebb 10 MB lehet');
  });

  it('gives 502 for malformed model output', async () => {
    for (const reply of ['nem json', '{"store": "X"}', '{"items": "nincs"}', '']) {
      fake.reply = async () => reply;
      const res = await upload(tokens.mate, jpg, 502);
      expect(res.body.title).toBe('Nem sikerült kiolvasni a blokkot');
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    }
  });

  it('gives 502 when DeepSeek fails and 504 on timeout', async () => {
    fake.reply = async () => {
      throw new DeepSeekError(500);
    };
    const failed = await upload(tokens.mate, jpg, 502);
    expect(failed.body.title).toBe('A blokk beolvasó szolgáltatás nem érhető el');

    let aborted = false;
    fake.reply = (signal) =>
      new Promise<string>(() => {
        signal.addEventListener('abort', () => (aborted = true));
      });
    const slow = await upload(tokens.mate, jpg, 504);
    expect(slow.body.title).toBe('A blokk beolvasása túl sokáig tartott');
    expect(aborted).toBe(true);
  });

  it('enforces the daily per-user and the monthly global limit with 429', async () => {
    const limits = app.get<ReceiptScanOptions>(RECEIPT_SCAN_OPTIONS);
    await connection.collection('receiptScanUsage').deleteMany({});
    limits.dailyPerUser = 2;
    limits.monthlyLimit = 3;
    fake.reply = async () => goodReply;

    await upload(tokens.dora, jpg, 200);
    await upload(tokens.dora, jpg, 200);
    const daily = await upload(tokens.dora, jpg, 429);
    expect(daily.body.title).toBe('Elérted a napi blokk beolvasási keretet');

    // A napi elutasítás nem fogyasztja a havi keretet.
    await upload(tokens.anna, jpg, 200);
    const monthly = await upload(tokens.anna, jpg, 429);
    expect(monthly.body.title).toBe('A havi blokk beolvasási keret elfogyott');
    expect(monthly.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('runs in the background with Prefer: respond-async and only the owner can poll it', async () => {
    // Az előző teszt kimerítette a kereteket.
    await connection.collection('receiptScanUsage').deleteMany({});
    let release: (v: string) => void = () => undefined;
    fake.reply = () => new Promise<string>((resolve) => (release = resolve));
    const http = () => request(app.getHttpServer());
    const started = await http()
      .post('/api/v1/receipt-scans')
      .set('Authorization', `Bearer ${tokens.anna}`)
      .set('Prefer', 'respond-async')
      .attach('image', jpg.buf, { filename: jpg.name, contentType: jpg.type })
      .expect(202);
    seen.push(started.text);
    expect(started.body).toEqual({ id: expect.any(String), status: 'pending' });
    const poll = (token: string) => http().get(`/api/v1/receipt-scans/jobs/${started.body.id}`).set('Authorization', `Bearer ${token}`);

    expect((await poll(tokens.anna).expect(200)).body.status).toBe('pending');
    await poll(tokens.dora).expect(404);

    release(goodReply);
    await new Promise((r) => setTimeout(r, 50));
    const done = await poll(tokens.anna).expect(200);
    seen.push(done.text);
    expect(done.body.status).toBe('done');
    expect(done.body.result.items).toHaveLength(2);

    // A háttérben fellépő hiba is lekérdezhető (pl. értelmezhetetlen válasz → 502 címmel).
    fake.reply = async () => 'nem json';
    const bad = await http()
      .post('/api/v1/receipt-scans')
      .set('Authorization', `Bearer ${tokens.anna}`)
      .set('Prefer', 'respond-async')
      .attach('image', jpg.buf, { filename: jpg.name, contentType: jpg.type })
      .expect(202);
    await new Promise((r) => setTimeout(r, 50));
    const failed = await poll(tokens.anna).expect(200);
    const failedJob = await http().get(`/api/v1/receipt-scans/jobs/${bad.body.id}`).set('Authorization', `Bearer ${tokens.anna}`).expect(200);
    expect(failed.body.status).toBe('done');
    expect(failedJob.body).toMatchObject({ status: 'error', error: { status: 502, title: 'Nem sikerült kiolvasni a blokkot' } });
  });

  it('never returns the API key (INV-6)', () => {
    expect(seen.length).toBeGreaterThan(10);
    for (const text of seen) expect(text).not.toContain(SECRET_KEY);
  });
});

describe('Blokk beolvasás kulcs nélkül (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const t = await createScanApp({});
    app = t.app;
    close = t.close;
    await t.users.create({ name: 'Nagy Máté', email: 'mate@pelda.hu', password: 'Titkos123' });
  });
  afterAll(() => close());

  it('answers 503 when DEEPSEEK_API_KEY is missing', async () => {
    const { token } = await login(app, 'mate@pelda.hu', 'Titkos123');
    const res = await request(app.getHttpServer())
      .post('/api/v1/receipt-scans')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', jpeg, { filename: 'blokk.jpg', contentType: 'image/jpeg' })
      .expect(503);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body.title).toBe('A blokk beolvasás nincs beállítva');
  });
});

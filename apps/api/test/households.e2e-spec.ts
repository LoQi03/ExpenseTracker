import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, login } from './test-app.js';

describe('Háztartások (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let mate: { token: string; id: string };
  let dora: { token: string; id: string };
  let idegen: { token: string; id: string };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    for (const [name, email] of [['Nagy Máté', 'mate@pelda.hu'], ['Hajdu Dóra', 'dora@pelda.hu'], ['Idegen Iván', 'ivan@pelda.hu']]) {
      await t.users.create({ name: name!, email: email!, password: 'Titkos123' });
    }
    const l = async (email: string) => {
      const s = await login(app, email, 'Titkos123');
      return { token: s.token, id: s.body.user.id as string };
    };
    mate = await l('mate@pelda.hu');
    dora = await l('dora@pelda.hu');
    idegen = await l('ivan@pelda.hu');
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });

  it('creates households, lists them in Háztartásaim and isolates non-members (INV-1)', async () => {
    const a = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Kossuth utca' }).expect(201);
    expect(a.body).toMatchObject({ name: 'Kossuth utca', myRole: 'owner' });
    expect(a.body.members).toEqual([{ userId: mate.id, name: 'Nagy Máté', initials: 'NM', role: 'owner', active: true }]);
    await http().post('/api/v1/households').set(as(mate)).send({ name: 'Balaton' }).expect(201);

    const mine = await http().get('/api/v1/me/households').set(as(mate)).expect(200);
    expect(mine.body.map((h: { name: string }) => h.name)).toEqual(['Balaton', 'Kossuth utca']);
    expect((await http().get('/api/v1/me/households').set(as(dora)).expect(200)).body).toEqual([]);

    await http().get(`/api/v1/households/${a.body.id}`).set(as(idegen)).expect(403);
    await http().patch(`/api/v1/households/${a.body.id}`).set(as(idegen)).send({ name: 'X' }).expect(403);
    await http().get('/api/v1/households/000000000000000000000000').set(as(mate)).expect(404);
  });

  it('protects owner actions and keeps at least one owner', async () => {
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Teszt' }).expect(201);
    await http().delete(`/api/v1/households/${h.body.id}/members/${mate.id}`).set(as(mate)).expect(409);
    await http().patch(`/api/v1/households/${h.body.id}`).set(as(mate)).send({ name: '' }).expect(400);
    await http().delete(`/api/v1/households/${h.body.id}`).set(as(mate)).expect(204);
    await http().get(`/api/v1/households/${h.body.id}`).set(as(mate)).expect(404);
  });

  it('removes members, lets them leave, and keeps their name snapshot (Story 2.4)', async () => {
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Tagok' }).expect(201);
    const inv = await http().post(`/api/v1/households/${h.body.id}/invites`).set(as(mate)).expect(201);
    const token = (inv.body.url as string).split('/meghivo/')[1];
    await http().post(`/api/v1/invites/${token}/accept`).set(as(dora)).expect(200);
    await http().post(`/api/v1/invites/${token}/accept`).set(as(idegen)).expect(200);

    // Tag nem távolíthat el mást.
    await http().delete(`/api/v1/households/${h.body.id}/members/${idegen.id}`).set(as(dora)).expect(403);
    const removed = await http().delete(`/api/v1/households/${h.body.id}/members/${idegen.id}`).set(as(mate)).expect(200);
    expect(removed.body.members).toContainEqual(expect.objectContaining({ userId: idegen.id, name: 'Idegen Iván', active: false }));
    await http().get(`/api/v1/households/${h.body.id}`).set(as(idegen)).expect(403);

    // Tulajdon átadása után az eredeti tulajdonos is kiléphet.
    await http().patch(`/api/v1/households/${h.body.id}/members/${dora.id}`).set(as(mate)).send({ role: 'owner' }).expect(200);
    await http().delete(`/api/v1/households/${h.body.id}/members/${mate.id}`).set(as(mate)).expect(200);
    const mine = await http().get('/api/v1/me/households').set(as(mate)).expect(200);
    expect(mine.body.map((x: { id: string }) => x.id)).not.toContain(h.body.id);
  });
});

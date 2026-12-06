import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { shiftMonth, todayInBudapest } from '@expensetracker/shared';
import { createTestApp, login } from './test-app.js';

describe('Személyes tételek (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let mate: { token: string };
  let dora: { token: string };

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    await t.users.create({ name: 'Nagy Máté', email: 'mate@pelda.hu', password: 'Titkos123' });
    await t.users.create({ name: 'Hajdu Dóra', email: 'dora@pelda.hu', password: 'Titkos123' });
    mate = await login(app, 'mate@pelda.hu', 'Titkos123');
    dora = await login(app, 'dora@pelda.hu', 'Titkos123');
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });
  const base = '/api/v1/me/transactions';

  it('creates, lists by month (newest first) with sums, updates and soft-deletes', async () => {
    const bike = await http()
      .post(base).set(as(mate))
      .send({ type: 'income', date: '2026-11-20', title: 'Eladtam a régi biciklit', amountHuf: 45000 })
      .expect(201);
    expect(bike.body).toMatchObject({ type: 'income', amountHuf: 45000, note: '' });
    const lunch = await http()
      .post(base).set(as(mate))
      .send({ type: 'expense', date: '2026-11-25', title: 'Ebéd', amountHuf: 3200, note: 'menü' })
      .expect(201);
    await http().post(base).set(as(mate)).send({ type: 'expense', date: '2026-11-01', title: 'Mozi', amountHuf: 2800 }).expect(201);
    // Hónaphatár: december 1. már nem november.
    await http().post(base).set(as(mate)).send({ type: 'expense', date: '2026-12-01', title: 'Kávé', amountHuf: 900 }).expect(201);

    const nov = await http().get(`${base}?month=2026-11`).set(as(mate)).expect(200);
    expect(nov.body.items.map((t: { title: string }) => t.title)).toEqual(['Ebéd', 'Eladtam a régi biciklit', 'Mozi']);
    expect(nov.body).toMatchObject({ month: '2026-11', incomeHuf: 45000, expenseHuf: 6000 });

    const upd = await http()
      .put(`${base}/${lunch.body.id}`).set(as(mate))
      .send({ type: 'expense', date: '2026-11-25', title: 'Ebéd', amountHuf: 3500 })
      .expect(200);
    expect(upd.body.amountHuf).toBe(3500);
    expect(upd.body.note).toBe('');

    await http().delete(`${base}/${bike.body.id}`).set(as(mate)).expect(204);
    await http().get(`${base}/${bike.body.id}`).set(as(mate)).expect(404);
    const after = await http().get(`${base}?month=2026-11`).set(as(mate)).expect(200);
    expect(after.body).toMatchObject({ incomeHuf: 0, expenseHuf: 6300 });
    expect(after.body.items).toHaveLength(2);
  });

  it('defaults to the current Budapest month', async () => {
    const month = todayInBudapest().slice(0, 7);
    await http().post(base).set(as(dora)).send({ type: 'income', date: `${month}-01`, title: 'Ajándék', amountHuf: 1000 }).expect(201);
    await http()
      .post(base).set(as(dora))
      .send({ type: 'income', date: `${shiftMonth(month, -1)}-28`, title: 'Régi', amountHuf: 5 })
      .expect(201);
    const res = await http().get(base).set(as(dora)).expect(200);
    expect(res.body).toMatchObject({ month, incomeHuf: 1000, expenseHuf: 0 });
  });

  it('never shows another user personal data (INV-2)', async () => {
    const own = await http().post(base).set(as(mate)).send({ type: 'income', date: '2026-10-05', title: 'Fizu', amountHuf: 1 }).expect(201);
    const id = own.body.id as string;
    await http().get(`${base}/${id}`).set(as(dora)).expect(404);
    await http().put(`${base}/${id}`).set(as(dora)).send({ type: 'income', date: '2026-10-05', title: 'X', amountHuf: 2 }).expect(404);
    await http().delete(`${base}/${id}`).set(as(dora)).expect(404);
    const list = await http().get(`${base}?month=2026-10`).set(as(dora)).expect(200);
    expect(list.body.items).toEqual([]);
    await http().get(`${base}/${id}`).set(as(mate)).expect(200);
    await http().get(`${base}/nem-azonosito`).set(as(mate)).expect(404);
    await http().get(base).expect(401);
  });

  it('validates input', async () => {
    await http().post(base).set(as(mate)).send({ type: 'expense', date: '2026-11-01', title: '', amountHuf: 10 }).expect(400);
    await http().post(base).set(as(mate)).send({ type: 'expense', date: '2026-11-01', title: 'A', amountHuf: 0 }).expect(400);
    await http().post(base).set(as(mate)).send({ type: 'expense', date: '2026-11-01', title: 'A', amountHuf: 10.5 }).expect(400);
    await http().post(base).set(as(mate)).send({ type: 'gift', date: '2026-11-01', title: 'A', amountHuf: 10 }).expect(400);
    await http().get(`${base}?month=2026-13`).set(as(mate)).expect(400);
  });
});

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { todayInBudapest } from '@expensetracker/shared';
import { HouseholdExpensesService } from '../src/modules/household-expenses/household-expenses.service.js';
import { HouseholdsService } from '../src/modules/households/households.service.js';
import { createTestApp, login } from './test-app.js';

describe('Háztartási kiadások (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let mate: { token: string; id: string };
  let dora: { token: string; id: string };
  let idegen: { token: string; id: string };
  let hid: string;
  let base: string;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    for (const [name, email] of [['Nagy Máté', 'mate@pelda.hu'], ['Hajdu Dóra', 'dora@pelda.hu'], ['Idegen Iván', 'ivan@pelda.hu'], ['Kis Zoltán', 'zoli@pelda.hu']]) {
      await t.users.create({ name: name!, email: email!, password: 'Titkos123' });
    }
    const l = async (email: string) => {
      const s = await login(app, email, 'Titkos123');
      return { token: s.token, id: s.body.user.id as string };
    };
    mate = await l('mate@pelda.hu');
    dora = await l('dora@pelda.hu');
    idegen = await l('ivan@pelda.hu');
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Kossuth utca' }).expect(201);
    hid = h.body.id;
    base = `/api/v1/households/${hid}/expenses`;
    // Dóra meghívó nélkül, közvetlenül a service-en át lesz tag.
    const households = app.get(HouseholdsService);
    await households.addMember(await households.getById(hid), { id: dora.id, name: 'Hajdu Dóra' });
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });

  it('creates, reads, updates and soft-deletes an expense with server-side total (INV-3)', async () => {
    const created = await http()
      .post(base)
      .set(as(mate))
      .send({
        date: '2026-11-15',
        store: 'Spar',
        totalHuf: 1,
        items: [
          { name: 'Kenyér', quantity: 1, totalHuf: 650, purchasedBy: [mate.id] },
          { name: 'Tej', quantity: 2, totalHuf: 1001, purchasedBy: [mate.id, dora.id] },
        ],
      })
      .expect(201);
    expect(created.body).toMatchObject({
      householdId: hid,
      date: '2026-11-15',
      store: 'Spar',
      note: '',
      totalHuf: 1651,
      createdBy: mate.id,
    });
    expect(created.body.items[1]).toEqual({ name: 'Tej', quantity: 2, totalHuf: 1001, purchasedBy: [mate.id, dora.id] });
    const url = `${base}/${created.body.id}`;

    const got = await http().get(url).set(as(dora)).expect(200);
    expect(got.body).toEqual(created.body);

    const updated = await http()
      .put(url)
      .set(as(dora))
      .send({ date: '2026-11-16', store: 'Lidl', note: 'javítva', items: [{ name: 'Sajt', totalHuf: 2000, purchasedBy: [dora.id] }] })
      .expect(200);
    expect(updated.body).toMatchObject({ date: '2026-11-16', store: 'Lidl', note: 'javítva', totalHuf: 2000, createdBy: mate.id });
    expect(updated.body.items).toEqual([{ name: 'Sajt', quantity: 1, totalHuf: 2000, purchasedBy: [dora.id] }]);

    await http().delete(url).set(as(mate)).expect(204);
    await http().get(url).set(as(mate)).expect(404);
    await http().put(url).set(as(mate)).send(updated.body).expect(404);
    const list = await http().get(`${base}?month=2026-11`).set(as(mate)).expect(200);
    expect(list.body.items.map((e: { id: string }) => e.id)).not.toContain(created.body.id);
  });

  it('filters by month, newest first, default current Budapest month', async () => {
    const add = (date: string, store: string) =>
      http().post(base).set(as(mate)).send({ date, store, items: [{ name: 'X', totalHuf: 100, purchasedBy: [mate.id] }] }).expect(201);
    await add('2026-10-31', 'Október vége');
    await add('2026-10-01', 'Október eleje');
    await add('2026-10-15', 'Október közepe');
    await add('2026-09-30', 'Szeptember');
    const today = todayInBudapest();
    await add(today, 'Ma');

    const oct = await http().get(`${base}?month=2026-10`).set(as(dora)).expect(200);
    expect(oct.body).toMatchObject({ total: 3, page: 1 });
    expect(oct.body.items.map((e: { store: string }) => e.store)).toEqual(['Október vége', 'Október közepe', 'Október eleje']);

    const paged = await http().get(`${base}?month=2026-10&page=2&pageSize=2`).set(as(mate)).expect(200);
    expect(paged.body).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(paged.body.items).toHaveLength(1);

    const current = await http().get(base).set(as(mate)).expect(200);
    expect(current.body.items.map((e: { store: string }) => e.store)).toContain('Ma');
    await http().get(`${base}?month=2026-13`).set(as(mate)).expect(400);
    await http().get(`${base}?pageSize=101`).set(as(mate)).expect(400);

    const forReports = await app.get(HouseholdExpensesService).listForMonth([hid], '2026-10');
    expect(forReports).toHaveLength(3);
    expect(forReports[0]).toMatchObject({ householdId: hid, totalHuf: 100, items: [{ totalHuf: 100, purchasedBy: [mate.id] }] });
  });

  it('isolates non-members (INV-1)', async () => {
    const e = await http()
      .post(base)
      .set(as(mate))
      .send({ date: '2026-11-01', items: [{ name: 'X', totalHuf: 10, purchasedBy: [mate.id] }] })
      .expect(201);
    await http().get(base).set(as(idegen)).expect(403);
    await http().get(`${base}/${e.body.id}`).set(as(idegen)).expect(403);
    await http().post(base).set(as(idegen)).send({ date: '2026-11-01', items: [{ name: 'X', totalHuf: 10, purchasedBy: [idegen.id] }] }).expect(403);
    await http().put(`${base}/${e.body.id}`).set(as(idegen)).send({ date: '2026-11-01', items: [{ name: 'X', totalHuf: 10, purchasedBy: [idegen.id] }] }).expect(403);
    await http().delete(`${base}/${e.body.id}`).set(as(idegen)).expect(403);
    // Más háztartás azonosítójával sem érhető el.
    const other = await http().post('/api/v1/households').set(as(idegen)).send({ name: 'Másik' }).expect(201);
    await http().get(`/api/v1/households/${other.body.id}/expenses/${e.body.id}`).set(as(idegen)).expect(404);
  });

  it('validates items and purchasedBy members', async () => {
    const res = await http()
      .post(base)
      .set(as(mate))
      .send({ date: '2026-11-02', items: [{ name: 'A', totalHuf: 10, purchasedBy: [mate.id] }, { name: 'B', totalHuf: 10, purchasedBy: [mate.id, idegen.id] }] })
      .expect(400);
    expect(res.body.errors).toEqual([{ path: 'items.1.purchasedBy.1', message: expect.any(String) }]);

    const empty = await http().post(base).set(as(mate)).send({ date: '2026-11-02', items: [{ name: 'A', totalHuf: 10, purchasedBy: [] }] }).expect(400);
    expect(empty.body.errors[0].path).toBe('items.0.purchasedBy');
    await http().post(base).set(as(mate)).send({ date: '2026-11-02', items: [{ name: 'A', totalHuf: 10.5, purchasedBy: [mate.id] }] }).expect(400);
    await http().post(base).set(as(mate)).send({ date: '2026-11-02', items: [] }).expect(400);
  });

  it('keeps former members valid for purchasedBy', async () => {
    const households = app.get(HouseholdsService);
    const s = await login(app, 'zoli@pelda.hu', 'Titkos123');
    const zoli = { token: s.token, id: s.body.user.id as string };
    await households.addMember(await households.getById(hid), { id: zoli.id, name: 'Kis Zoltán' });
    await households.removeMember(await households.getById(hid), zoli.id);
    const res = await http()
      .post(base)
      .set(as(mate))
      .send({ date: '2026-11-03', items: [{ name: 'Pizza', totalHuf: 1000, purchasedBy: [mate.id, dora.id, zoli.id] }] })
      .expect(201);
    expect(res.body.items[0].purchasedBy).toEqual([mate.id, dora.id, zoli.id]);
    await http().get(base).set(as(zoli)).expect(403);
  });
});

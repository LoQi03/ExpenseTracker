import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { subscriptionOccurrence, subscriptionOccurrences, todayInBudapest } from '@expensetracker/shared';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { HouseholdsService } from '../src/modules/households/households.service.js';
import { Subscription } from '../src/modules/subscriptions/subscription.schema.js';
import { SubscriptionsService } from '../src/modules/subscriptions/subscriptions.service.js';
import { createTestApp, login } from './test-app.js';

interface ExpenseBody {
  id: string;
  date: string;
  store: string;
  totalHuf: number;
  subscriptionId: string | null;
  items: { name: string; totalHuf: number; purchasedBy: string[] }[];
}

describe('Előfizetések (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let mate: { token: string; id: string };
  let dora: { token: string; id: string };
  let idegen: { token: string; id: string };
  let hid: string;
  let base: string;
  const today = todayInBudapest();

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
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Kossuth utca' }).expect(201);
    hid = h.body.id;
    base = `/api/v1/households/${hid}/subscriptions`;
    const households = app.get(HouseholdsService);
    await households.addMember(await households.getById(hid), { id: dora.id, name: 'Hajdu Dóra' });
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });

  /** A háztartás összes kiadása a megadott napokat tartalmazó hónapokban. */
  async function expensesOf(subscriptionId: string, dates: string[]): Promise<ExpenseBody[]> {
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    const all: ExpenseBody[] = [];
    for (const month of months) {
      const res = await http().get(`/api/v1/households/${hid}/expenses`).query({ month, pageSize: 100 }).set(as(mate)).expect(200);
      all.push(...(res.body.items as ExpenseBody[]));
    }
    return all.filter((e) => e.subscriptionId === subscriptionId).sort((a, b) => a.date.localeCompare(b.date));
  }

  it('records the past and today’s payments as shared expenses on creation', async () => {
    const startDate = subscriptionOccurrence(today, 1, -3);
    const expected = subscriptionOccurrences({ startDate, intervalMonths: 1, endDate: null }, today);
    expect(expected.length).toBeGreaterThanOrEqual(3);

    const created = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'Netflix', amountHuf: 4999, startDate, sharedBy: [mate.id, dora.id], note: 'Prémium' })
      .expect(201);
    expect(created.body).toMatchObject({
      householdId: hid,
      name: 'Netflix',
      amountHuf: 4999,
      intervalMonths: 1,
      startDate,
      endDate: null,
      sharedBy: [mate.id, dora.id],
      note: 'Prémium',
      monthlyCostHuf: 4999,
      createdBy: mate.id,
    });
    expect(created.body.nextDueDate > today).toBe(true);

    const generated = await expensesOf(created.body.id, expected);
    expect(generated.map((e) => e.date)).toEqual(expected);
    expect(generated[0]).toMatchObject({ store: 'Netflix', totalHuf: 4999 });
    expect(generated[0]!.items).toEqual([{ name: 'Netflix', quantity: 1, totalHuf: 4999, purchasedBy: [mate.id, dora.id] }]);

    // Ismételt olvasás és párhuzamos rögzítés sem duplikál.
    const service = app.get(SubscriptionsService);
    await Promise.all([service.generateDue([hid]), service.generateDue([hid]), http().get(base).set(as(dora)).expect(200)]);
    expect((await expensesOf(created.body.id, expected)).length).toBe(expected.length);

    // Törölt (generált) kiadás nem jön vissza.
    await http().delete(`/api/v1/households/${hid}/expenses/${generated[0]!.id}`).set(as(dora)).expect(204);
    await service.generateDue([hid]);
    expect((await expensesOf(created.body.id, expected)).map((e) => e.date)).toEqual(expected.slice(1));
  });

  it('records later payments when they come due, with the updated amount', async () => {
    const created = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'Biztosítás', amountHuf: 30000, intervalMonths: 3, startDate: today, sharedBy: [mate.id] })
      .expect(201);
    expect(created.body.monthlyCostHuf).toBe(10000);
    const next = subscriptionOccurrence(today, 3, 1);
    expect(created.body.nextDueDate).toBe(next);
    expect((await expensesOf(created.body.id, [today])).map((e) => e.date)).toEqual([today]);

    const updated = await http()
      .put(`${base}/${created.body.id}`)
      .set(as(dora))
      .send({ name: 'Biztosítás', amountHuf: 33000, intervalMonths: 3, startDate: today, sharedBy: [mate.id, dora.id] })
      .expect(200);
    expect(updated.body).toMatchObject({ amountHuf: 33000, sharedBy: [mate.id, dora.id], nextDueDate: next });

    await app.get(SubscriptionsService).generateDue([hid], next);
    const all = await expensesOf(created.body.id, [today, next]);
    expect(all.map((e) => [e.date, e.totalHuf])).toEqual([
      [today, 30000],
      [next, 33000],
    ]);
  });

  it('stops at the end date and does nothing before the start date', async () => {
    const future = subscriptionOccurrence(today, 1, 2);
    const later = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'Edzőterem', amountHuf: 12000, startDate: future, sharedBy: [mate.id] })
      .expect(201);
    expect(later.body.nextDueDate).toBe(future);
    expect(await expensesOf(later.body.id, [today, future])).toEqual([]);

    const startDate = subscriptionOccurrence(today, 1, -5);
    const endDate = subscriptionOccurrence(today, 1, -4);
    const ended = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'Régi tárhely', amountHuf: 990, startDate, endDate, sharedBy: [mate.id] })
      .expect(201);
    expect(ended.body.nextDueDate).toBeNull();
    expect((await expensesOf(ended.body.id, [startDate, endDate])).map((e) => e.date)).toEqual([startDate, endDate]);
  });

  it('stops after deletion and keeps the recorded expenses', async () => {
    const created = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'Spotify', amountHuf: 2000, startDate: today, sharedBy: [mate.id] })
      .expect(201);
    await http().delete(`${base}/${created.body.id}`).set(as(mate)).expect(204);
    await http().get(`${base}/${created.body.id}`).set(as(mate)).expect(404);
    const list = await http().get(base).set(as(mate)).expect(200);
    expect(list.body.map((s: { name: string }) => s.name)).not.toContain('Spotify');

    const next = subscriptionOccurrence(today, 1, 1);
    await app.get(SubscriptionsService).generateDue([hid], next);
    expect((await expensesOf(created.body.id, [today, next])).map((e) => e.date)).toEqual([today]);
  });

  it('records due payments when the expenses or the monthly report are read', async () => {
    // Mintha tegnap mentették volna, és azóta nem rögzített semmit: közvetlenül a gyűjteménybe írjuk.
    const model = app.get<Model<Subscription>>(getModelToken(Subscription.name));
    const sub = await model.create({
      householdId: new Types.ObjectId(hid),
      name: 'Internet',
      amountHuf: 8000,
      intervalMonths: 1,
      startDate: today,
      endDate: null,
      sharedBy: [new Types.ObjectId(mate.id)],
      generatedThrough: null,
      nextDueDate: today,
      createdBy: new Types.ObjectId(mate.id),
    });
    const id = sub._id.toString();

    const report = await http().get('/api/v1/me/reports/monthly').query({ month: today.slice(0, 7) }).set(as(mate)).expect(200);
    expect(report.body.households[0].totalHuf).toBeGreaterThanOrEqual(8000);
    expect((await expensesOf(id, [today])).map((e) => e.date)).toEqual([today]);
    expect((await model.findById(id).lean())?.generatedThrough).toBe(today);
  });

  it('validates input and members, isolates non-members (INV-1)', async () => {
    const bad = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'X', amountHuf: 100, startDate: today, sharedBy: [mate.id, idegen.id] })
      .expect(400);
    expect(bad.body.errors).toEqual([{ path: 'sharedBy.1', message: expect.any(String) }]);

    const badEnd = await http()
      .post(base)
      .set(as(mate))
      .send({ name: 'X', amountHuf: 100, startDate: today, endDate: subscriptionOccurrence(today, 1, -1), sharedBy: [mate.id] })
      .expect(400);
    expect(badEnd.body.errors.map((e: { path: string }) => e.path)).toContain('endDate');

    await http().post(base).set(as(mate)).send({ name: 'X', amountHuf: 100, intervalMonths: 0, startDate: today, sharedBy: [mate.id] }).expect(400);

    await http().get(base).set(as(idegen)).expect(403);
    await http().post(base).set(as(idegen)).send({ name: 'X', amountHuf: 100, startDate: today, sharedBy: [idegen.id] }).expect(403);
  });
});

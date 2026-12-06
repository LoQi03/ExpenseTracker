import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { HouseholdsService } from '../src/modules/households/households.service.js';
import { createTestApp, login } from './test-app.js';

describe('Havi kimutatás (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let mate: { token: string; id: string };
  let dora: { token: string; id: string };
  let kossuth: string;
  let balaton: string;

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });
  const report = (u: { token: string }, month: string) =>
    http().get(`/api/v1/me/reports/monthly?month=${month}`).set(as(u)).expect(200);

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    await t.users.create({ name: 'Nagy Máté', email: 'mate@pelda.hu', password: 'Titkos123' });
    await t.users.create({ name: 'Hajdu Dóra', email: 'dora@pelda.hu', password: 'Titkos123' });
    const l = async (email: string) => {
      const s = await login(app, email, 'Titkos123');
      return { token: s.token, id: s.body.user.id as string };
    };
    mate = await l('mate@pelda.hu');
    dora = await l('dora@pelda.hu');

    // Két háztartás; Dóra csak a Kossuth utcában tag.
    kossuth = (await http().post('/api/v1/households').set(as(mate)).send({ name: 'Kossuth utca' }).expect(201)).body.id;
    balaton = (await http().post('/api/v1/households').set(as(mate)).send({ name: 'Balaton' }).expect(201)).body.id;
    const households = app.get(HouseholdsService);
    await households.addMember(await households.getById(kossuth), { id: dora.id, name: 'Hajdu Dóra' });

    await http().patch('/api/v1/me/profile').set(as(mate)).send({ monthlyIncomeHuf: 400000 }).expect(200);

    const expense = (householdId: string, date: string, items: unknown[]) =>
      http().post(`/api/v1/households/${householdId}/expenses`).set(as(mate)).send({ date, store: 'Spar', items }).expect(201);
    await expense(kossuth, '2026-11-03', [
      { name: 'Kenyér', quantity: 1, totalHuf: 1001, purchasedBy: [mate.id, dora.id] }, // Máté 501, Dóra 500
      { name: 'Sör', quantity: 2, totalHuf: 800, purchasedBy: [mate.id] },
      { name: 'Smink', quantity: 1, totalHuf: 3000, purchasedBy: [dora.id] },
    ]);
    await expense(kossuth, '2026-11-30', [{ name: 'Tej', quantity: 1, totalHuf: 333, purchasedBy: [dora.id, mate.id] }]); // Dóra 167, Máté 166
    await expense(balaton, '2026-11-15', [{ name: 'Fa', quantity: 1, totalHuf: 5000, purchasedBy: [mate.id] }]);
    // Más hónap: nem számít bele.
    await expense(kossuth, '2026-12-01', [{ name: 'Bor', quantity: 1, totalHuf: 9999, purchasedBy: [mate.id] }]);

    const tx = (u: { token: string }, body: object) => http().post('/api/v1/me/transactions').set(as(u)).send(body).expect(201);
    await tx(mate, { type: 'income', date: '2026-11-10', title: 'Eladtam a régi biciklit', amountHuf: 30000 });
    await tx(mate, { type: 'expense', date: '2026-11-11', title: 'Mozi', amountHuf: 6533 });
    await tx(dora, { type: 'expense', date: '2026-11-12', title: 'Fodrász', amountHuf: 12000 });
  });
  afterAll(() => close());

  it('computes my month to the forint (AD-8)', async () => {
    const res = await report(mate, '2026-11');
    // Háztartási rész: 501 + 800 + 166 (Kossuth) + 5000 (Balaton) = 6467; személyes 6533 → összesen 13000.
    expect(res.body).toEqual({
      month: '2026-11',
      regularIncomeHuf: 400000,
      otherIncomeHuf: 30000,
      incomeHuf: 430000,
      personalExpenseHuf: 6533,
      householdShareHuf: 6467,
      totalExpenseHuf: 13000,
      personalPct: 50,
      householdPct: 50,
      balanceHuf: 417000,
      households: [
        { householdId: balaton, name: 'Balaton', myShareHuf: 5000, totalHuf: 5000 },
        { householdId: kossuth, name: 'Kossuth utca', myShareHuf: 1467, totalHuf: 5134 },
      ],
    });
  });

  it('shows the other member only their own share and personal data (INV-2)', async () => {
    const res = await report(dora, '2026-11');
    expect(res.body).toMatchObject({
      regularIncomeHuf: 0,
      otherIncomeHuf: 0,
      personalExpenseHuf: 12000,
      householdShareHuf: 3667, // 500 + 3000 + 167
      totalExpenseHuf: 15667,
      personalPct: 77,
      householdPct: 23,
      balanceHuf: -15667,
      households: [{ householdId: kossuth, name: 'Kossuth utca', myShareHuf: 3667, totalHuf: 5134 }],
    });
  });

  it('returns zeros for an empty month and validates the month', async () => {
    const res = await report(dora, '2025-01');
    expect(res.body).toMatchObject({ incomeHuf: 0, totalExpenseHuf: 0, personalPct: 0, householdPct: 0, balanceHuf: 0 });
    await http().get('/api/v1/me/reports/monthly?month=2026-1').set(as(mate)).expect(400);
    await http().get('/api/v1/me/reports/monthly').expect(401);
  });
});

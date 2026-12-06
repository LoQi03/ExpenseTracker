import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { Invite } from '../src/modules/invites/invite.schema.js';
import { createTestApp, login } from './test-app.js';

describe('Meghívók (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;
  let invites: Model<Invite>;
  let mate: { token: string; id: string };
  let dora: { token: string; id: string };
  let ivan: { token: string; id: string };
  let householdId: string;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    invites = app.get<Model<Invite>>(getModelToken(Invite.name));
    for (const [name, email] of [['Nagy Máté', 'mate@pelda.hu'], ['Hajdu Dóra', 'dora@pelda.hu'], ['Idegen Iván', 'ivan@pelda.hu']]) {
      await t.users.create({ name: name!, email: email!, password: 'Titkos123' });
    }
    const l = async (email: string) => {
      const s = await login(app, email, 'Titkos123');
      return { token: s.token, id: s.body.user.id as string };
    };
    mate = await l('mate@pelda.hu');
    dora = await l('dora@pelda.hu');
    ivan = await l('ivan@pelda.hu');
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Kossuth utca' }).expect(201);
    householdId = h.body.id;
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());
  const as = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });
  const tokenOf = (url: string) => url.split('/meghivo/')[1]!;

  it('creates a 7-day multi-use link, stores only the hash, and lets members join (AD-5)', async () => {
    const res = await http()
      .post(`/api/v1/households/${householdId}/invites`)
      .set(as(mate))
      .set('Origin', 'https://kassza.pelda.hu')
      .expect(201);
    expect(res.body.url).toMatch(/^https:\/\/kassza\.pelda\.hu\/meghivo\/[A-Za-z0-9_-]{43}$/);
    const token = tokenOf(res.body.url);
    const days = (Date.parse(res.body.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThanOrEqual(7);

    const stored = await invites.findById(res.body.id).lean();
    expect(stored!.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(token);

    const list = await http().get(`/api/v1/households/${householdId}/invites`).set(as(mate)).expect(200);
    expect(list.body).toEqual([{ id: res.body.id, expiresAt: res.body.expiresAt, createdAt: res.body.createdAt }]);

    // Bejelentkezés nélkül is látszik az előnézet.
    const preview = await http().get(`/api/v1/invites/${token}`).expect(200);
    expect(preview.body).toEqual({ householdName: 'Kossuth utca', memberCount: 1, valid: true });

    // Elfogadás csak bejelentkezve.
    await http().post(`/api/v1/invites/${token}/accept`).expect(401);
    const joined = await http().post(`/api/v1/invites/${token}/accept`).set(as(dora)).expect(200);
    expect(joined.body).toMatchObject({ id: householdId, myRole: 'member' });
    expect(joined.body.members.map((m: { name: string }) => m.name)).toEqual(['Nagy Máté', 'Hajdu Dóra']);
    // Újra elfogadva nem hiba, és nem duplikál.
    const again = await http().post(`/api/v1/invites/${token}/accept`).set(as(dora)).expect(200);
    expect(again.body.members).toHaveLength(2);
    // Többször használható.
    await http().post(`/api/v1/invites/${token}/accept`).set(as(ivan)).expect(200);
    expect((await invites.findById(res.body.id).lean())!.uses).toBe(2);
    expect((await http().get(`/api/v1/me/households`).set(as(ivan)).expect(200)).body).toHaveLength(1);
  });

  it('allows invite management only for owners', async () => {
    await http().post(`/api/v1/households/${householdId}/invites`).set(as(dora)).expect(403);
    await http().get(`/api/v1/households/${householdId}/invites`).set(as(dora)).expect(403);
    const other = await http().post('/api/v1/households').set(as(dora)).send({ name: 'Másik' }).expect(201);
    await http().post(`/api/v1/households/${other.body.id}/invites`).set(as(mate)).expect(403);
  });

  it('rejects revoked, expired and unknown links (INV-4)', async () => {
    const created = await http().post(`/api/v1/households/${householdId}/invites`).set(as(mate)).expect(201);
    const token = tokenOf(created.body.url);
    await http().delete(`/api/v1/households/${householdId}/invites/${created.body.id}`).set(as(mate)).expect(204);
    const revoked = await http().get(`/api/v1/invites/${token}`).expect(200);
    expect(revoked.body).toMatchObject({ valid: false, reason: 'A meghívót visszavonták' });
    const gone = await http().post(`/api/v1/invites/${token}/accept`).set(as(ivan)).expect(410);
    expect(gone.headers['content-type']).toContain('application/problem+json');
    expect(gone.body.title).toBe('A meghívót visszavonták');
    const list = await http().get(`/api/v1/households/${householdId}/invites`).set(as(mate)).expect(200);
    expect(list.body.map((i: { id: string }) => i.id)).not.toContain(created.body.id);

    const old = await http().post(`/api/v1/households/${householdId}/invites`).set(as(mate)).expect(201);
    await invites.updateOne({ _id: old.body.id }, { expiresAt: new Date(Date.now() - 1000) });
    const expired = await http().post(`/api/v1/invites/${tokenOf(old.body.url)}/accept`).set(as(ivan)).expect(410);
    expect(expired.body.title).toBe('A meghívó lejárt');

    const unknown = await http().get('/api/v1/invites/nincs-ilyen-token').expect(404);
    expect(unknown.body.title).toBe('A meghívó nem létezik');
    await http().post('/api/v1/invites/nincs-ilyen-token/accept').set(as(ivan)).expect(404);
    await http().delete(`/api/v1/households/${householdId}/invites/000000000000000000000000`).set(as(mate)).expect(404);
  });

  it('treats links of a deleted household as unknown', async () => {
    const h = await http().post('/api/v1/households').set(as(mate)).send({ name: 'Törlendő' }).expect(201);
    const inv = await http().post(`/api/v1/households/${h.body.id}/invites`).set(as(mate)).expect(201);
    await http().delete(`/api/v1/households/${h.body.id}`).set(as(mate)).expect(204);
    await http().post(`/api/v1/invites/${tokenOf(inv.body.url)}/accept`).set(as(dora)).expect(404);
  });
});

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp, login } from './test-app.js';

describe('Auth és profil (e2e)', () => {
  let app: INestApplication;
  let close: () => Promise<void>;

  beforeAll(async () => {
    const t = await createTestApp();
    app = t.app;
    close = t.close;
    await t.users.create({ name: 'Nagy Máté', email: 'mate@pelda.hu', password: 'Titkos123' });
    await t.users.create({ name: 'Hajdu Dóra', email: 'dora@pelda.hu', password: 'Titkos123' });
  });
  afterAll(() => close());

  const http = () => request(app.getHttpServer());

  it('health is public', async () => {
    const res = await http().get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', database: 'up' });
  });

  it('registers a new user and logs them in', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ name: 'Kiss Anna', email: ' ANNA@pelda.hu ', password: 'Jelszo123' })
      .expect(201);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ email: 'anna@pelda.hu', name: 'Kiss Anna', initials: 'KA', monthlyIncomeHuf: null });
    expect(res.body.user.passwordHash).toBeUndefined();
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0];
    expect(cookie).toMatch(/^et_rt=/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('rejects a taken e-mail and a short password with field errors', async () => {
    const taken = await http()
      .post('/api/v1/auth/register')
      .send({ name: 'Más', email: 'mate@pelda.hu', password: 'Jelszo123' })
      .expect(409);
    expect(taken.body.errors).toEqual([{ path: 'email', message: 'Ez az e-mail cím már foglalt.' }]);
    const short = await http()
      .post('/api/v1/auth/register')
      .send({ name: 'Más', email: 'mas@pelda.hu', password: 'rovid' })
      .expect(400);
    expect(short.body.errors[0].path).toBe('password');
  });

  it('gives the same problem+json for a wrong password and an unknown email', async () => {
    const wrong = await http().post('/api/v1/auth/login').send({ email: 'mate@pelda.hu', password: 'rossz' }).expect(401);
    const unknown = await http().post('/api/v1/auth/login').send({ email: 'nincs@pelda.hu', password: 'rossz' }).expect(401);
    expect(wrong.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.title).toBe('Hibás e-mail cím vagy jelszó');
  });

  it('locks the account after 5 failed attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await http().post('/api/v1/auth/login').send({ email: 'dora@pelda.hu', password: 'rossz' }).expect(401);
    }
    const locked = await http().post('/api/v1/auth/login').send({ email: 'dora@pelda.hu', password: 'Titkos123' }).expect(423);
    expect(locked.body.title).toBe('A fiók zárolva');
  });

  it('rejects protected endpoints without a token', async () => {
    await http().get('/api/v1/auth/me').expect(401);
    await http().get('/api/v1/me/profile').set('Authorization', 'Bearer nem-jo').expect(401);
  });

  it('refreshes with rotation and logs out; the session lasts 30 days', async () => {
    const { token, cookie } = await login(app, 'mate@pelda.hu', 'Titkos123');
    await http().get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`).expect(200);

    const refreshed = await http().post('/api/v1/auth/refresh').set('Cookie', cookie).expect(200);
    const setCookie = ([] as string[]).concat(refreshed.headers['set-cookie'] ?? [])[0]!;
    const expires = new Date(/Expires=([^;]+)/.exec(setCookie)![1]!).getTime();
    expect(expires - Date.now()).toBeGreaterThan(29 * 86_400_000);
    const newCookie = setCookie.split(';')[0]!;
    expect(newCookie).not.toBe(cookie);
    await http().post('/api/v1/auth/refresh').set('Cookie', cookie).expect(401);

    await http().post('/api/v1/auth/logout').set('Cookie', newCookie).expect(204);
    await http().post('/api/v1/auth/refresh').set('Cookie', newCookie).expect(401);
  });

  it('updates the profile name and monthly income (whole forints only)', async () => {
    const { token } = await login(app, 'mate@pelda.hu', 'Titkos123');
    const auth = { Authorization: `Bearer ${token}` };
    const res = await http()
      .patch('/api/v1/me/profile')
      .set(auth)
      .send({ name: 'Nagy Máté Péter', monthlyIncomeHuf: 650000 })
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Nagy Máté Péter', initials: 'NP', monthlyIncomeHuf: 650000 });
    await http().patch('/api/v1/me/profile').set(auth).send({ monthlyIncomeHuf: 12.5 }).expect(400);
    const me = await http().get('/api/v1/me/profile').set(auth).expect(200);
    expect(me.body.monthlyIncomeHuf).toBe(650000);
    await http().patch('/api/v1/me/profile').set(auth).send({ name: 'Nagy Máté' }).expect(200);
  });

  it('changes the password and ends the other sessions', async () => {
    const first = await login(app, 'mate@pelda.hu', 'Titkos123');
    const second = await login(app, 'mate@pelda.hu', 'Titkos123');

    await http()
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${second.token}`)
      .send({ currentPassword: 'rossz', newPassword: 'UjJelszo123' })
      .expect(400);
    const changed = await http()
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${second.token}`)
      .send({ currentPassword: 'Titkos123', newPassword: 'UjJelszo123' })
      .expect(200);

    await http().get('/api/v1/auth/me').set('Authorization', `Bearer ${first.token}`).expect(401);
    await http().post('/api/v1/auth/refresh').set('Cookie', first.cookie).expect(401);
    await http().get('/api/v1/auth/me').set('Authorization', `Bearer ${changed.body.accessToken}`).expect(200);
    await login(app, 'mate@pelda.hu', 'UjJelszo123');
  });
});

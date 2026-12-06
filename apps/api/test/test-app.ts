import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { setupApp } from '../src/setup-app.js';

/**
 * Valódi MongoDB replica setet használ (MONGODB_TEST_URI, alapértelmezés: a docker compose
 * mongo-ja). Minden tesztfájl saját, véletlen nevű adatbázist kap, amelyet a végén töröl.
 */
export async function createTestApp(): Promise<{
  app: INestApplication;
  users: UsersService;
  close: () => Promise<void>;
}> {
  const base = process.env.MONGODB_TEST_URI ?? 'mongodb://localhost:27017/?replicaSet=rs0';
  const url = new URL(base);
  url.pathname = `/expensetracker_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  process.env.MONGODB_URI = url.toString();
  process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
  process.env.COOKIE_SECURE = 'false';
  process.env.NODE_ENV = 'test';

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = setupApp(moduleRef.createNestApplication({ logger: process.env.E2E_LOG ? ['error'] : false }));
  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  await connection.syncIndexes();
  return {
    app,
    users: app.get(UsersService),
    close: async () => {
      await connection.dropDatabase();
      await app.close();
    },
  };
}

export async function login(app: INestApplication, email: string, password: string) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password })
    .expect(200);
  const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!;
  return { token: res.body.accessToken as string, cookie: cookie.split(';')[0]!, body: res.body };
}

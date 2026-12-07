import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadDotEnvFile, loadEnv } from './config/env.js';
import { setupApp } from './setup-app.js';

async function bootstrap() {
  loadDotEnvFile();
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json: env.NODE_ENV === 'production' }),
  });
  setupApp(app);
  if (env.CORS_ORIGIN) app.enableCors({ origin: env.CORS_ORIGIN, credentials: true });
  app.enableShutdownHooks();
  await app.listen(env.PORT);
  // A Node alapból 300 s után bontja a kérést; a blokk beolvasás (DEEPSEEK_TIMEOUT_SECONDS) ennél tovább tarthat.
  const server = app.getHttpServer() as import('node:http').Server;
  server.requestTimeout = 660_000;
  server.setTimeout(660_000);
}
await bootstrap();

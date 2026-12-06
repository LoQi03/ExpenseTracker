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
}
await bootstrap();

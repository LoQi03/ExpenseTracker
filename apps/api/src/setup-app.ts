import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';

/** A main.ts és az e2e tesztek közös alkalmazás-beállítása. */
export function setupApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  return app;
}

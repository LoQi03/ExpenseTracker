import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI kötelező'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET legalább 32 karakter'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(15 * 60),
  // AD-2: a telepített app ritkán nyílik meg, ezért 30 nap.
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  CORS_ORIGIN: z.string().optional(),
  // A meghívó linkekhez (E02); pl. https://kassza.pelda.hu
  PUBLIC_APP_URL: z.string().optional(),
  // AD-7: blokk beolvasás (E05). Az 5. epicig opcionális.
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z.string().default('https://api.deepseek.com'),
  DEEPSEEK_MODEL: z.string().default('deepseek-flash'),
  DEEPSEEK_MONTHLY_SCAN_LIMIT: z.coerce.number().int().positive().default(1000),
  // Ennyi ideig várunk a DeepSeek válaszára. A webes app háttérben futtatja a beolvasást és rövid
  // kérésekkel kérdezi le, így ezt nem korlátozza sem az nginx, sem a telefon (a kliens 12 percig vár).
  DEEPSEEK_TIMEOUT_SECONDS: z.coerce.number().int().min(5).max(700).default(600),
});

export type Env = z.infer<typeof envSchema>;

/** Helyi fejlesztéshez: ha van .env fájl a munkakönyvtárban, betölti (a shell változói elsőbbséget élveznek). */
export function loadDotEnvFile(path = '.env'): void {
  try {
    process.loadEnvFile(path);
  } catch {
    // Nincs .env fájl: csak a környezeti változók számítanak.
  }
}

/** Induláskor validálja a környezeti változókat; hibánál nem indul az API. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Hibás vagy hiányzó környezeti változók:\n${issues}`);
  }
  return result.data;
}

export const ENV = Symbol('ENV');

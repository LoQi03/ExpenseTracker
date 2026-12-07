import { defineConfig, devices } from '@playwright/test';

/**
 * A fő felhasználói utak böngészős tesztje, INV-7 szerint először telefon méretben.
 * Saját portokon indítja az API-t (3100) és a webet (4300) egy külön adatbázissal,
 * amelyet minden futás előtt üríti. Előfeltétel: futó MongoDB és lefordított API (`npm run build -w api`).
 */
const mongoBase = process.env.MONGODB_TEST_URI ?? 'mongodb://localhost:27017/?replicaSet=rs0';
const url = new URL(mongoBase);
url.pathname = '/expensetracker_ui_e2e';
const MONGODB_URI = url.toString();

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  // A CI gépen (Drone) az api, web és ui pipeline párhuzamosan fut, és a regisztráció / belépés
  // argon2id hash-elése ott több másodperc is lehet: az alap 5 s-os várakozás kevés volt.
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  use: {
    baseURL: 'http://localhost:4300',
    locale: 'hu-HU',
    timezoneId: 'Europe/Budapest',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'telefon-android', use: { ...devices['Pixel 7'] } },
    { name: 'telefon-iphone', use: { ...devices['iPhone 14'], browserName: 'chromium' } },
    { name: 'asztali', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } },
  ],
  webServer: [
    {
      command: 'node reset-db.mjs && node ../apps/api/dist/main.js',
      url: 'http://localhost:3100/api/v1/health',
      env: {
        MONGODB_URI,
        JWT_SECRET: 'e2e-secret-that-is-at-least-32-characters',
        COOKIE_SECURE: 'false',
        PORT: '3100',
      },
      reuseExistingServer: false,
      timeout: 60_000,
  // A CI gépen (Drone) az api, web és ui pipeline párhuzamosan fut, és a regisztráció / belépés
  // argon2id hash-elése ott több másodperc is lehet: az alap 5 s-os várakozás kevés volt.
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
    },
    {
      command: 'npx ng serve --port 4300 --proxy-config ../../e2e/proxy.conf.json',
      cwd: '../apps/web',
      url: 'http://localhost:4300',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});

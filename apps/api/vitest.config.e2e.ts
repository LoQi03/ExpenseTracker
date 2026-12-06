import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // A CI gépen (Drone) a fájlok párhuzamosan futnak, és az argon2id hash-elés (regisztráció,
    // belépés, hibás jelszó) CPU-igényes: az alap 5 s / 10 s ott kevés volt.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Legfeljebb 2 tesztfájl egyszerre, hogy a hash-elések ne fojtsák meg egymást a CI gépen.
    maxWorkers: 2,
  },
});

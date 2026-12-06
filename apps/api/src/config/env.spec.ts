import { loadEnv } from './env.js';

describe('loadEnv', () => {
  const valid = {
    MONGODB_URI: 'mongodb://localhost:27017/expensetracker',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('applies defaults', () => {
    const env = loadEnv(valid);
    expect(env.PORT).toBe(3000);
    expect(env.COOKIE_SECURE).toBe(true);
    expect(env.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(30);
    expect(env.DEEPSEEK_MODEL).toBe('deepseek-flash');
  });

  it('fails with a readable message when a required variable is missing', () => {
    expect(() => loadEnv({ JWT_SECRET: 'x'.repeat(32) })).toThrow(/MONGODB_URI/);
    expect(() => loadEnv({ MONGODB_URI: 'mongodb://x', JWT_SECRET: 'rovid' })).toThrow(/JWT_SECRET/);
  });
});

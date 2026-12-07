import { describe, expect, it } from 'vitest';
import { splitEvenly } from './money.js';
import {
  nextSubscriptionOccurrence,
  subscriptionOccurrence,
  subscriptionOccurrences,
  subscriptionSchema,
} from './subscriptions.js';
import { initialsOf, registerSchema, updateProfileSchema } from './users.js';

describe('splitEvenly', () => {
  it('splits evenly and gives the remainder to the first parts', () => {
    expect(splitEvenly(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEvenly(1001, 3)).toEqual([334, 334, 333]);
    expect(splitEvenly(0, 2)).toEqual([0, 0]);
  });

  it('always sums to the total', () => {
    for (const [total, n] of [[999, 4], [1, 5], [123457, 7]] as const) {
      expect(splitEvenly(total, n).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('rejects invalid input', () => {
    expect(() => splitEvenly(10.5, 2)).toThrow();
    expect(() => splitEvenly(10, 0)).toThrow();
  });
});

describe('initialsOf', () => {
  it('uses the first and last word', () => {
    expect(initialsOf('Nagy Máté')).toBe('NM');
    expect(initialsOf('  hajdu   dóra ')).toBe('HD');
    expect(initialsOf('Kiss Anna Mária')).toBe('KM');
  });

  it('handles a single word and empty input', () => {
    expect(initialsOf('éva')).toBe('ÉV');
    expect(initialsOf('')).toBe('?');
  });
});

describe('schemas', () => {
  it('normalises the e-mail on registration', () => {
    const parsed = registerSchema.parse({ name: ' Máté ', email: ' MATE@Pelda.hu ', password: 'Jelszo123' });
    expect(parsed).toMatchObject({ name: 'Máté', email: 'mate@pelda.hu' });
  });

  it('accepts only whole forints for the income', () => {
    expect(updateProfileSchema.safeParse({ monthlyIncomeHuf: 450000 }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ monthlyIncomeHuf: null }).success).toBe(true);
    expect(updateProfileSchema.safeParse({ monthlyIncomeHuf: 10.5 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ monthlyIncomeHuf: -1 }).success).toBe(false);
  });
});

describe('subscriptions', () => {
  const id = 'a'.repeat(24);

  it('keeps the day of month, clamped to shorter months', () => {
    expect(subscriptionOccurrence('2026-01-31', 1, 0)).toBe('2026-01-31');
    expect(subscriptionOccurrence('2026-01-31', 1, 1)).toBe('2026-02-28');
    expect(subscriptionOccurrence('2026-01-31', 1, 2)).toBe('2026-03-31');
    expect(subscriptionOccurrence('2027-12-31', 2, 1)).toBe('2028-02-29');
    expect(subscriptionOccurrence('2026-11-15', 3, 1)).toBe('2027-02-15');
    expect(subscriptionOccurrence('2026-05-10', 12, 2)).toBe('2028-05-10');
  });

  it('lists due dates between after (exclusive) and until (inclusive), up to the end date', () => {
    const sub = { startDate: '2026-01-10', intervalMonths: 2, endDate: null };
    expect(subscriptionOccurrences(sub, '2026-07-09')).toEqual(['2026-01-10', '2026-03-10', '2026-05-10']);
    expect(subscriptionOccurrences(sub, '2026-07-10', '2026-03-10')).toEqual(['2026-05-10', '2026-07-10']);
    expect(subscriptionOccurrences({ ...sub, endDate: '2026-04-01' }, '2026-12-31')).toEqual(['2026-01-10', '2026-03-10']);
    expect(subscriptionOccurrences(sub, '2026-01-09')).toEqual([]);
  });

  it('finds the next due date', () => {
    const sub = { startDate: '2026-01-10', intervalMonths: 1, endDate: '2026-03-10' };
    expect(nextSubscriptionOccurrence(sub, null)).toBe('2026-01-10');
    expect(nextSubscriptionOccurrence(sub, '2026-01-10')).toBe('2026-02-10');
    expect(nextSubscriptionOccurrence(sub, '2026-03-10')).toBeNull();
  });

  it('validates the request', () => {
    const base = { name: 'Netflix', amountHuf: 4990, startDate: '2026-01-05', sharedBy: [id] };
    expect(subscriptionSchema.parse(base)).toMatchObject({ intervalMonths: 1, endDate: null, note: '' });
    expect(subscriptionSchema.safeParse({ ...base, amountHuf: 0 }).success).toBe(false);
    expect(subscriptionSchema.safeParse({ ...base, intervalMonths: 0 }).success).toBe(false);
    expect(subscriptionSchema.safeParse({ ...base, sharedBy: [] }).success).toBe(false);
    const bad = subscriptionSchema.safeParse({ ...base, endDate: '2026-01-04' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(['endDate']);
  });
});

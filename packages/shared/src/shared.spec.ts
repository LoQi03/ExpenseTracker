import { describe, expect, it } from 'vitest';
import { splitEvenly } from './money.js';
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

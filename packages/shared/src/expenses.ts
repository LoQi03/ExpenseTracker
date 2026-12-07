import { z } from 'zod';
import { hufSchema } from './users.js';

/** Naptári nap `YYYY-MM-DD` formában (AD-11). */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dátum: ÉÉÉÉ-HH-NN.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Érvénytelen dátum.');

/** Hónap `YYYY-MM` formában. */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Hónap: ÉÉÉÉ-HH.');

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Érvénytelen azonosító.');

export const expenseItemSchema = z.object({
  name: z.string().trim().min(1, 'A tétel neve kötelező.').max(120),
  quantity: z.number().positive('Pozitív mennyiség.').max(100_000).default(1),
  /** A tétel ára összesen (a blokk sora), egész forint. */
  totalHuf: hufSchema,
  /** Ki vette: legalább egy tag (AD-6). Közös tételnél az ár egyenlően oszlik. */
  purchasedBy: z.array(objectIdSchema).min(1, 'Jelölj meg legalább egy tagot.').max(50),
});
export type ExpenseItemInput = z.input<typeof expenseItemSchema>;

export const householdExpenseSchema = z.object({
  date: isoDateSchema,
  store: z.string().trim().max(80).default(''),
  note: z.string().trim().max(500).default(''),
  items: z.array(expenseItemSchema).min(1, 'Legalább egy tétel kell.').max(200),
});
export type HouseholdExpenseRequest = z.input<typeof householdExpenseSchema>;

export interface ExpenseItemDto {
  name: string;
  quantity: number;
  totalHuf: number;
  purchasedBy: string[];
}

export interface HouseholdExpenseDto {
  id: string;
  householdId: string;
  date: string;
  store: string;
  note: string;
  items: ExpenseItemDto[];
  totalHuf: number;
  /** Ha egy előfizetés rögzítette automatikusan, annak azonosítója; különben null. */
  subscriptionId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const transactionTypes = ['income', 'expense'] as const;
export type TransactionType = (typeof transactionTypes)[number];

export const personalTransactionSchema = z.object({
  type: z.enum(transactionTypes),
  date: isoDateSchema,
  title: z.string().trim().min(1, 'A megnevezés kötelező.').max(120),
  amountHuf: hufSchema.refine((v) => v > 0, 'Az összeg legyen nagyobb nullánál.'),
  note: z.string().trim().max(500).default(''),
});
export type PersonalTransactionRequest = z.input<typeof personalTransactionSchema>;

export interface PersonalTransactionDto {
  id: string;
  type: TransactionType;
  date: string;
  title: string;
  amountHuf: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

/** Egy hónap a Europe/Budapest naptár szerint: [első nap, következő hónap első napja). */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return { from: `${month}-01`, to: `${next}-01` };
}

/** A mai nap / aktuális hónap Budapesten (a felületen és a szerveren ugyanaz). */
export function todayInBudapest(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(now);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

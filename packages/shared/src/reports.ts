import { z } from 'zod';
import type { ExpenseItemDto } from './expenses.js';
import { splitEvenly } from './money.js';

/** A tétel árából az adott felhasználóra eső rész (AD-6: egyenlő elosztás, a maradék elöl). */
export function shareOfItem(item: Pick<ExpenseItemDto, 'totalHuf' | 'purchasedBy'>, userId: string): number {
  const index = item.purchasedBy.indexOf(userId);
  if (index < 0) return 0;
  return splitEvenly(item.totalHuf, item.purchasedBy.length)[index]!;
}

/** Két összeg százalékos aránya egész százalékra, úgy, hogy a kettő összege 100 legyen. */
export function computeShares(personalHuf: number, householdHuf: number): { personalPct: number; householdPct: number } {
  const total = personalHuf + householdHuf;
  if (total === 0) return { personalPct: 0, householdPct: 0 };
  const personalPct = Math.round((personalHuf / total) * 100);
  return { personalPct, householdPct: 100 - personalPct };
}

export interface HouseholdReportDto {
  householdId: string;
  name: string;
  /** Az én részem a háztartás kiadásaiból. */
  myShareHuf: number;
  /** A háztartás teljes kiadása a hónapban. */
  totalHuf: number;
}

export interface MonthlyReportDto {
  month: string;
  /** Profil szerinti havi jövedelem (ha meg van adva). */
  regularIncomeHuf: number;
  /** Egyszeri / rögzített személyes bevételek. */
  otherIncomeHuf: number;
  incomeHuf: number;
  personalExpenseHuf: number;
  householdShareHuf: number;
  /** Az én összes kiadásom: személyes + háztartási részem. */
  totalExpenseHuf: number;
  personalPct: number;
  householdPct: number;
  balanceHuf: number;
  households: HouseholdReportDto[];
}

export const receiptScanItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().positive().max(100_000).catch(1),
  /** A tétel ára a kedvezmények levonása után. */
  totalHuf: z.number().int().min(0).max(100_000_000),
  /** A tételre jutó kedvezmény (már levonva a totalHuf-ból); 0, ha nincs. */
  discountHuf: z.number().int().min(0).max(100_000_000).catch(0).default(0),
});

/** AD-7: a DeepSeek válaszát ez validálja; csak javaslat, a felhasználó hagyja jóvá. */
export const receiptScanResultSchema = z.object({
  store: z.string().trim().max(80).catch(''),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .catch(null),
  totalHuf: z.number().int().min(0).max(100_000_000).nullable().catch(null),
  items: z.array(receiptScanItemSchema).max(200),
});
export type ReceiptScanResult = z.infer<typeof receiptScanResultSchema>;

/**
 * Háttérben futó beolvasás (`Prefer: respond-async`): a kliens rövid kérésekkel kérdezi le, így
 * a hosszú DeepSeek válaszidőt nem vágja el sem a telefon, sem egy proxy.
 */
export interface ReceiptScanJobDto {
  id: string;
  status: 'pending' | 'done' | 'error';
  result?: ReceiptScanResult;
  /** Hiba esetén ugyanaz a problem+json, amit a szinkron hívás adna. */
  error?: { title: string; status: number; detail?: string };
}

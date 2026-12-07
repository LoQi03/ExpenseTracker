import { z } from 'zod';
import { isoDateSchema } from './expenses.js';
import { hufSchema } from './users.js';

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Érvénytelen azonosító.');

/**
 * Ismétlődő háztartási kiadás (előfizetés, pl. Netflix, internet, biztosítás). Az esedékes
 * alkalmakkor a szerver magától rögzít egy háztartási kiadást a megadott tagok között elosztva.
 */
export const subscriptionSchema = z
  .object({
    name: z.string().trim().min(1, 'A megnevezés kötelező.').max(120),
    /** Egy alkalommal fizetett összeg, egész forint. */
    amountHuf: hufSchema.refine((v) => v > 0, 'Az összeg legyen nagyobb nullánál.'),
    /** Hány havonta kell fizetni (1 = havonta, 12 = évente). */
    intervalMonths: z
      .number({ error: 'Add meg, hány havonta kell fizetni.' })
      .int('Egész szám legyen.')
      .min(1, 'Legalább 1 hónap.')
      .max(60, 'Legfeljebb 60 hónap.')
      .default(1),
    /** Az első fizetés napja; a további alkalmak ugyanarra a napra esnek (hónap végén a hónap utolsó napjára). */
    startDate: isoDateSchema,
    /** Az utolsó lehetséges fizetés napja; null = határozatlan ideig. */
    endDate: isoDateSchema.nullable().default(null),
    /** Kik között oszlik az összeg (AD-6), sorrendben. */
    sharedBy: z.array(objectIdSchema).min(1, 'Jelölj meg legalább egy tagot.').max(50),
    note: z.string().trim().max(500).default(''),
  })
  .refine((v) => v.endDate === null || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'A vége nem lehet a kezdés előtt.',
  });
export type SubscriptionRequest = z.input<typeof subscriptionSchema>;

export interface SubscriptionDto {
  id: string;
  householdId: string;
  name: string;
  amountHuf: number;
  intervalMonths: number;
  startDate: string;
  endDate: string | null;
  sharedBy: string[];
  note: string;
  /** A következő, még nem rögzített fizetés napja; null, ha lejárt. */
  nextDueDate: string | null;
  /** Havi átlagos költség (összeg / hány havonta), egész forintra kerekítve. */
  monthlyCostHuf: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Az `index`-edik fizetés napja (0 = a kezdőnap). A nap a kezdőnap napja, rövidebb hónapban a hónap
 * utolsó napja (jan. 31. → febr. 28. → márc. 31.).
 */
export function subscriptionOccurrence(startDate: string, intervalMonths: number, index: number): string {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  const monthIndex = y * 12 + (m - 1) + index * intervalMonths;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const day = Math.min(d, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Fizetési napok növekvő sorrendben: `after` után (kizárólag), legfeljebb `until`-ig (bezárólag) és
 * legfeljebb az előfizetés végéig. `limit` védi a végtelen ciklust hibás adatnál.
 */
export function subscriptionOccurrences(
  sub: { startDate: string; intervalMonths: number; endDate: string | null },
  until: string,
  after: string | null = null,
  limit = 1000,
): string[] {
  const last = sub.endDate !== null && sub.endDate < until ? sub.endDate : until;
  const dates: string[] = [];
  for (let i = 0; dates.length < limit; i++) {
    const date = subscriptionOccurrence(sub.startDate, sub.intervalMonths, i);
    if (date > last) break;
    if (after === null || date > after) dates.push(date);
  }
  return dates;
}

/** Az első fizetési nap `after` után (kizárólag); null, ha az előfizetés addigra lejár. */
export function nextSubscriptionOccurrence(
  sub: { startDate: string; intervalMonths: number; endDate: string | null },
  after: string | null,
): string | null {
  for (let i = 0; i < 100_000; i++) {
    const date = subscriptionOccurrence(sub.startDate, sub.intervalMonths, i);
    if (sub.endDate !== null && date > sub.endDate) return null;
    if (after === null || date > after) return date;
  }
  return null;
}

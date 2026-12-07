import { receiptScanItemSchema, receiptScanResultSchema, type ReceiptScanResult } from '@expensetracker/shared';

/** Szám vagy számszerű szöveg („1 299 Ft”, „0,642”) → szám; különben null. */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/ft|huf/gi, '').replace(/[\s ]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

const toHuf = (value: unknown): number | null => {
  const n = toNumber(value);
  return n === null ? null : Math.round(n);
};

/**
 * Egy összeg levonása a tételekből az áruk arányában, egész forintra (legnagyobb maradék módszer).
 * Egyik tétel sem mehet 0 alá; a levont részt a tétel discountHuf mezőjéhez is hozzáadja.
 */
export function distributeDiscount(items: { totalHuf: number; discountHuf: number }[], amount: number): void {
  const base = items.reduce((s, i) => s + i.totalHuf, 0);
  const total = Math.min(Math.max(0, Math.round(amount)), base);
  if (total === 0 || base === 0) return;
  const exact = items.map((i) => (i.totalHuf * total) / base);
  const shares = exact.map(Math.floor);
  let rest = total - shares.reduce((a, b) => a + b, 0);
  const order = exact.map((e, idx) => [e - Math.floor(e), idx] as const).sort((a, b) => b[0] - a[0]);
  for (const [, idx] of order) {
    if (rest === 0) break;
    if (shares[idx]! < items[idx]!.totalHuf) {
      shares[idx]!++;
      rest--;
    }
  }
  items.forEach((item, idx) => {
    item.totalHuf -= shares[idx]!;
    item.discountHuf += shares[idx]!;
  });
}

/** A modell szövegéből kiveszi az első `{` és az utolsó `}` közti JSON objektumot. */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * AD-7: a modell válaszát a közös zod sémára igazítja. A hibás tételsorokat eldobja,
 * de ha nincs értelmezhető objektum vagy tétellista, null-t ad (→ 502).
 */
export function parseReceiptScan(text: string): ReceiptScanResult | null {
  const raw = extractJsonObject(text);
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj['items'])) return null;

  // Tételenkénti kedvezmény: a modell az eredeti sorárat és külön a kedvezményt adja, a levonás itt
  // történik (determinisztikusan), így nem tud kétszer levonódni.
  const items = obj['items']
    .map((item: unknown) => {
      if (typeof item !== 'object' || item === null) return null;
      const i = item as Record<string, unknown>;
      const original = toHuf(i['totalHuf']);
      // Negatív sor (pl. kedvezmény, amit a modell mégis tételnek vett) nem tétel.
      if (original === null || original < 0) return null;
      const discount = Math.min(original, Math.abs(toHuf(i['discountHuf']) ?? 0));
      const candidate = {
        name: typeof i['name'] === 'string' ? i['name'] : '',
        quantity: toNumber(i['quantity']) ?? 1,
        totalHuf: original - discount,
        discountHuf: discount,
      };
      const parsed = receiptScanItemSchema.safeParse(candidate);
      return parsed.success ? parsed.data : null;
    })
    .filter((i) => i !== null)
    .slice(0, 200);

  // Blokkszintű kedvezmény (pl. kupon): arányosan szétosztjuk a tételek között, hogy a tételek
  // összege a blokk végösszegével egyezzen.
  const receiptDiscount = Array.isArray(obj['discounts'])
    ? obj['discounts'].reduce((sum: number, d: unknown) => {
        const amount = typeof d === 'object' && d !== null ? toHuf((d as Record<string, unknown>)['amountHuf']) : null;
        return sum + (amount === null ? 0 : Math.abs(amount));
      }, 0)
    : 0;
  distributeDiscount(items, receiptDiscount);

  const result = receiptScanResultSchema.safeParse({
    store: typeof obj['store'] === 'string' ? obj['store'].trim().slice(0, 80) : '',
    date: obj['date'] ?? null,
    totalHuf: toHuf(obj['totalHuf']),
    items,
  });
  return result.success ? result.data : null;
}

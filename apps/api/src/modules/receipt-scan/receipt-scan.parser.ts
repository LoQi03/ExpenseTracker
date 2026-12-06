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

  const items = obj['items']
    .map((item: unknown) => {
      if (typeof item !== 'object' || item === null) return null;
      const i = item as Record<string, unknown>;
      const candidate = {
        name: typeof i['name'] === 'string' ? i['name'] : '',
        quantity: toNumber(i['quantity']) ?? 1,
        totalHuf: toHuf(i['totalHuf']),
      };
      const parsed = receiptScanItemSchema.safeParse(candidate);
      return parsed.success ? parsed.data : null;
    })
    .filter((i) => i !== null)
    .slice(0, 200);

  const result = receiptScanResultSchema.safeParse({
    store: typeof obj['store'] === 'string' ? obj['store'].trim().slice(0, 80) : '',
    date: obj['date'] ?? null,
    totalHuf: toHuf(obj['totalHuf']),
    items,
  });
  return result.success ? result.data : null;
}

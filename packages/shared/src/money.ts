/**
 * AD-6: közös tétel árának egyenlő elosztása egész forintokra. A maradék forintok a lista elején
 * állókhoz kerülnek, így a részek összege mindig pontosan a teljes összeg.
 */
export function splitEvenly(totalHuf: number, parts: number): number[] {
  if (!Number.isInteger(totalHuf) || totalHuf < 0) throw new RangeError('totalHuf: nemnegatív egész');
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError('parts: legalább 1');
  const base = Math.floor(totalHuf / parts);
  const remainder = totalHuf - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

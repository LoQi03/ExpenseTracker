import { distributeDiscount, parseReceiptScan } from './receipt-scan.parser.js';

describe('parseReceiptScan – kedvezmények', () => {
  it('levonja a tételhez tartozó kedvezményt, és nem enged negatív árat', () => {
    const r = parseReceiptScan(
      JSON.stringify({
        store: 'Lidl',
        date: '2026-12-07',
        totalHuf: 1349,
        items: [
          { name: 'TEJ 2,8% 1L', quantity: 2, totalHuf: 798, discountHuf: 150 },
          { name: 'KENYÉR', quantity: 1, totalHuf: 699, discountHuf: '-98 Ft' },
          { name: 'KEDVEZMÉNY', quantity: 1, totalHuf: -200 },
          { name: 'ZACSKÓ', quantity: 1, totalHuf: 100, discountHuf: 500 },
        ],
      }),
    )!;
    expect(r.items).toEqual([
      { name: 'TEJ 2,8% 1L', quantity: 2, totalHuf: 648, discountHuf: 150 },
      { name: 'KENYÉR', quantity: 1, totalHuf: 601, discountHuf: 98 },
      { name: 'ZACSKÓ', quantity: 1, totalHuf: 0, discountHuf: 100 },
    ]);
  });

  it('a blokkszintű kedvezményt arányosan osztja szét, forintra pontosan', () => {
    const r = parseReceiptScan(
      JSON.stringify({
        store: 'Spar',
        date: null,
        totalHuf: 2700,
        items: [
          { name: 'A', quantity: 1, totalHuf: 1000 },
          { name: 'B', quantity: 1, totalHuf: 2000 },
        ],
        discounts: [{ name: 'KUPON', amountHuf: -300 }],
      }),
    )!;
    expect(r.items.map((i) => [i.totalHuf, i.discountHuf])).toEqual([
      [900, 100],
      [1800, 200],
    ]);
    expect(r.items.reduce((s, i) => s + i.totalHuf, 0)).toBe(2700);
  });

  it('kedvezmény nélkül változatlan, discountHuf 0', () => {
    const r = parseReceiptScan('{"store":"","date":null,"totalHuf":null,"items":[{"name":"X","quantity":1,"totalHuf":500}]}')!;
    expect(r.items).toEqual([{ name: 'X', quantity: 1, totalHuf: 500, discountHuf: 0 }]);
  });
});

describe('distributeDiscount', () => {
  it('páratlan összegnél is pontos, és nem visz 0 alá', () => {
    const items = [
      { totalHuf: 333, discountHuf: 0 },
      { totalHuf: 333, discountHuf: 0 },
      { totalHuf: 334, discountHuf: 0 },
    ];
    distributeDiscount(items, 100);
    expect(items.reduce((s, i) => s + i.totalHuf, 0)).toBe(900);
    distributeDiscount(items, 5000);
    expect(items.every((i) => i.totalHuf === 0)).toBe(true);
  });
});

import { Pipe, PipeTransform } from '@angular/core';

const formatter = new Intl.NumberFormat('hu-HU', { style: 'currency', currency: 'HUF', maximumFractionDigits: 0 });

/** Egész forint megjelenítése: 12 345 Ft (INV-3). */
@Pipe({ name: 'huf' })
export class HufPipe implements PipeTransform {
  transform(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : formatter.format(value);
  }
}

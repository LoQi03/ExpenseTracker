import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { shiftMonth, todayInBudapest } from '@expensetracker/shared';
import { Icon } from './icon';

/** Hónapváltó (◀ 2026. november ▶). Telefonon a lista tetején, nagy érintési felülettel. */
@Component({
  selector: 'app-month-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="flex items-center justify-between gap-2 rounded-box bg-base-100 p-1 shadow-sm">
      <button type="button" class="btn btn-ghost btn-square" aria-label="Előző hónap" (click)="changed.emit(prev())">
        <app-icon name="chevron-left" />
      </button>
      <div class="text-center">
        <div class="font-semibold capitalize">{{ label() }}</div>
        @if (!isCurrent()) {
          <button type="button" class="link link-primary text-xs" (click)="changed.emit(current)">Ugrás a mai hónapra</button>
        }
      </div>
      <button
        type="button"
        class="btn btn-ghost btn-square"
        aria-label="Következő hónap"
        [disabled]="isCurrent()"
        (click)="changed.emit(next())"
      >
        <app-icon name="chevron-right" />
      </button>
    </div>
  `,
})
export class MonthPicker {
  /** `YYYY-MM` */
  readonly month = input.required<string>();
  readonly changed = output<string>();

  protected readonly current = todayInBudapest().slice(0, 7);
  protected readonly isCurrent = computed(() => this.month() >= this.current);
  protected readonly prev = computed(() => shiftMonth(this.month(), -1));
  protected readonly next = computed(() => shiftMonth(this.month(), 1));
  protected readonly label = computed(() => {
    const [y, m] = this.month().split('-').map(Number) as [number, number];
    return new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m - 1, 15)));
  });
}

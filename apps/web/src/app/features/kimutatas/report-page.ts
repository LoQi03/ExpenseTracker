import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { shiftMonth, todayInBudapest } from '@expensetracker/shared';
import { errorMessage } from '../../core/http/problem';
import { HufPipe } from '../../shared/ui/huf.pipe';
import { Icon } from '../../shared/ui/icon';
import { MonthPicker } from '../../shared/ui/month-picker';
import { monthOrCurrent } from '../szemelyes/personal.api';
import { ReportsApi } from './reports.api';

/** Story 6.2: havi kimutatás – összkiadás, személyes / háztartási arány, bevétel, egyenleg, bontás. */
@Component({
  selector: 'app-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HufPipe, Icon, MonthPicker],
  template: `
    <h1 class="mb-4 text-2xl font-bold">Kimutatás</h1>
    <app-month-picker [month]="month()" (changed)="changeMonth($event)" />

    @if (report.hasValue()) {
      @let r = report.value();
      @if (isEmpty()) {
        <div class="card mt-4 bg-base-100 shadow-sm" (touchstart)="touchStart($event)" (touchend)="touchEnd($event)">
          <div class="card-body items-center gap-2 p-6 text-center">
            <app-icon name="chart" [size]="48" class="text-primary" />
            <h2 class="card-title">Nincs rögzített tétel ebben a hónapban</h2>
            <p class="text-sm opacity-80">A háztartási kiadások és a személyes tételek rögzítése után itt látod, hova ment a pénzed.</p>
            <div class="mt-2 grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2">
              <a class="btn btn-primary" routerLink="/kiadasok">Háztartási kiadások</a>
              <a class="btn btn-outline" routerLink="/szemelyes" [queryParams]="{ honap: month() }">Személyes tételek</a>
            </div>
          </div>
        </div>
      } @else {
        <!-- Fő kártya: húzással is lehet hónapot váltani. -->
        <section
          class="card mt-4 touch-pan-y bg-base-100 shadow-sm"
          aria-label="Havi kiadás"
          (touchstart)="touchStart($event)"
          (touchend)="touchEnd($event)"
        >
          <div class="card-body gap-4 p-4">
            <div class="text-center">
              <div class="text-sm opacity-70">Összes kiadásom</div>
              <div class="text-4xl font-bold tabular-nums">{{ r.totalExpenseHuf | huf }}</div>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div class="flex flex-col items-center gap-2 rounded-box bg-base-200 p-3">
                <div
                  class="radial-progress text-secondary"
                  [style.--value]="r.personalPct"
                  style="--size: 5rem; --thickness: 0.5rem"
                  role="progressbar"
                  [attr.aria-valuenow]="r.personalPct"
                  aria-label="Személyes kiadás aránya"
                >
                  {{ r.personalPct }}%
                </div>
                <div class="text-center">
                  <div class="text-xs opacity-70">Személyes</div>
                  <div class="font-semibold tabular-nums">{{ r.personalExpenseHuf | huf }}</div>
                </div>
              </div>

              <button
                type="button"
                class="flex min-h-11 flex-col items-center gap-2 rounded-box bg-base-200 p-3 hover:bg-base-300 focus-visible:bg-base-300"
                [attr.aria-expanded]="expanded()"
                aria-controls="household-breakdown"
                (click)="expanded.set(!expanded())"
              >
                <div
                  class="radial-progress text-primary"
                  [style.--value]="r.householdPct"
                  style="--size: 5rem; --thickness: 0.5rem"
                  role="progressbar"
                  [attr.aria-valuenow]="r.householdPct"
                  aria-label="Háztartási rész aránya"
                >
                  {{ r.householdPct }}%
                </div>
                <div class="text-center">
                  <div class="flex items-center justify-center gap-1 text-xs opacity-70">
                    Háztartási részem
                    <app-icon name="chevron-down" [size]="14" class="transition-transform" [class.rotate-180]="expanded()" />
                  </div>
                  <div class="font-semibold tabular-nums">{{ r.householdShareHuf | huf }}</div>
                </div>
              </button>
            </div>
          </div>
        </section>

        <!-- Háztartásonkénti bontás (a háztartási részre koppintva nyílik). -->
        @if (expanded()) {
          <section id="household-breakdown" class="mt-3 flex flex-col gap-2" aria-label="Háztartásonkénti bontás">
            @for (h of r.households; track h.householdId) {
              <div class="card bg-base-100 shadow-sm">
                <div class="card-body gap-2 p-4">
                  <div class="flex items-center justify-between gap-2">
                    <h3 class="min-w-0 truncate font-semibold">
                      <app-icon name="home" [size]="16" class="mr-1 align-[-2px] opacity-70" />{{ h.name }}
                    </h3>
                    <span class="shrink-0 font-semibold tabular-nums">{{ h.myShareHuf | huf }}</span>
                  </div>
                  <progress
                    class="progress progress-primary w-full"
                    [value]="h.myShareHuf"
                    [max]="h.totalHuf || 1"
                    [attr.aria-label]="h.name + ': az én részem a teljes kiadásból'"
                  ></progress>
                  <div class="flex justify-between text-xs opacity-70">
                    <span>Az én részem</span>
                    <span class="tabular-nums">Háztartás összesen: {{ h.totalHuf | huf }}</span>
                  </div>
                </div>
              </div>
            } @empty {
              <p class="rounded-box bg-base-100 p-4 text-sm opacity-80">Nem vagy tagja egy háztartásnak sem.</p>
            }
          </section>
        }

        <section class="card mt-4 bg-base-100 shadow-sm" aria-label="Bevétel és egyenleg">
          <div class="card-body gap-2 p-4">
            <div class="flex justify-between gap-2">
              <span class="opacity-80">Havi jövedelem</span>
              <span class="tabular-nums">{{ r.regularIncomeHuf | huf }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="opacity-80">Egyéb bevétel</span>
              <span class="tabular-nums">{{ r.otherIncomeHuf | huf }}</span>
            </div>
            <div class="flex justify-between gap-2 border-t border-base-300 pt-2 font-semibold">
              <span>Bevétel összesen</span>
              <span class="text-success tabular-nums">{{ r.incomeHuf | huf }}</span>
            </div>
            <div class="flex justify-between gap-2">
              <span class="opacity-80">Kiadás összesen</span>
              <span class="text-error tabular-nums">−{{ r.totalExpenseHuf | huf }}</span>
            </div>
            <div class="flex items-baseline justify-between gap-2 border-t border-base-300 pt-2">
              <span class="font-semibold">Egyenleg</span>
              <span
                class="text-2xl font-bold tabular-nums"
                [class.text-success]="r.balanceHuf >= 0"
                [class.text-error]="r.balanceHuf < 0"
              >
                {{ r.balanceHuf | huf }}
              </span>
            </div>
            @if (r.regularIncomeHuf === 0) {
              <p class="text-xs opacity-70">
                Tipp: a havi jövedelmedet a <a routerLink="/profil" class="link">Profil</a> oldalon adhatod meg; csak te látod.
              </p>
            }
          </div>
        </section>
      }
    } @else if (report.error()) {
      <div role="alert" class="alert alert-error mt-4">
        <span>{{ errorText() }}</span>
        <button type="button" class="btn btn-sm" (click)="report.reload()">Újra</button>
      </div>
    } @else {
      <div class="flex justify-center py-12"><span class="loading loading-spinner loading-lg"></span></div>
    }
  `,
})
export class ReportPage {
  private readonly api = inject(ReportsApi);
  private readonly router = inject(Router);

  /** Query paraméter: `?honap=YYYY-MM`. */
  readonly honap = input<string>();
  protected readonly month = computed(() => monthOrCurrent(this.honap()));
  protected readonly expanded = signal(false);

  protected readonly report = rxResource({
    params: () => this.month(),
    stream: ({ params }) => this.api.monthly(params),
  });

  /** Üres hónap: se kiadás, se egyszeri bevétel, a háztartásokban sincs tétel. */
  protected readonly isEmpty = computed(() => {
    if (!this.report.hasValue()) return false;
    const r = this.report.value();
    return r.totalExpenseHuf === 0 && r.otherIncomeHuf === 0 && r.households.every((h) => h.totalHuf === 0);
  });
  protected readonly errorText = computed(() => errorMessage(this.report.error()));

  protected changeMonth(month: string): void {
    void this.router.navigate([], { queryParams: { honap: month }, replaceUrl: true });
  }

  // Vízszintes húzás: balra a következő, jobbra az előző hónap.
  private touch: { x: number; y: number } | null = null;

  protected touchStart(event: TouchEvent): void {
    const t = event.changedTouches[0];
    this.touch = t ? { x: t.clientX, y: t.clientY } : null;
  }

  protected touchEnd(event: TouchEvent): void {
    const t = event.changedTouches[0];
    const start = this.touch;
    this.touch = null;
    if (!t || !start) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const target = shiftMonth(this.month(), dx < 0 ? 1 : -1);
    if (target > todayInBudapest().slice(0, 7)) return;
    this.changeMonth(target);
  }
}

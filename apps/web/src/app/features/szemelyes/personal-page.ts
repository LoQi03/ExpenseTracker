import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/http/problem';
import { HufPipe } from '../../shared/ui/huf.pipe';
import { Icon } from '../../shared/ui/icon';
import { MonthPicker } from '../../shared/ui/month-picker';
import { monthOrCurrent, PersonalApi } from './personal.api';

/** Story 4.2: a hónap személyes bevételei és kiadásai, felül az összesítés, alul a két fő gomb. */
@Component({
  selector: 'app-personal-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, HufPipe, Icon, MonthPicker],
  template: `
    <h1 class="mb-4 text-2xl font-bold">Személyes</h1>
    <app-month-picker [month]="month()" (changed)="changeMonth($event)" />

    @if (data.hasValue()) {
      @let d = data.value();
      <section class="card mt-4 bg-base-100 shadow-sm" aria-label="Havi összesítés">
        <div class="grid grid-cols-3 divide-x divide-base-300 p-3 text-center">
          <div class="px-1">
            <div class="text-xs opacity-70">Bevétel</div>
            <div class="font-semibold text-success tabular-nums">{{ d.incomeHuf | huf }}</div>
          </div>
          <div class="px-1">
            <div class="text-xs opacity-70">Kiadás</div>
            <div class="font-semibold text-error tabular-nums">{{ d.expenseHuf | huf }}</div>
          </div>
          <div class="px-1">
            <div class="text-xs opacity-70">Egyenleg</div>
            <div class="font-semibold tabular-nums" [class.text-success]="balance() >= 0" [class.text-error]="balance() < 0">
              {{ balance() | huf }}
            </div>
          </div>
        </div>
      </section>

      @if (d.items.length === 0) {
        <div class="card mt-4 bg-base-100 shadow-sm">
          <div class="card-body items-center gap-2 p-6 text-center">
            <app-icon name="wallet" [size]="48" class="text-primary" />
            <h2 class="card-title">Nincs tétel ebben a hónapban</h2>
            <p class="text-sm opacity-80">Rögzítsd a saját kiadásaidat, vagy ha eladtál valamit, a bevételt.</p>
          </div>
        </div>
      } @else {
        <ul class="mt-4 flex flex-col gap-2">
          @for (t of d.items; track t.id) {
            <li>
              <a
                class="card flex min-h-16 flex-row items-center gap-3 bg-base-100 p-3 shadow-sm hover:bg-base-200 focus-visible:bg-base-200"
                [routerLink]="['/szemelyes', t.id]"
                [queryParams]="{ honap: month() }"
              >
                <span
                  class="flex size-10 shrink-0 items-center justify-center rounded-full"
                  [class]="t.type === 'income' ? 'bg-success/15 text-success' : 'bg-error/15 text-error'"
                >
                  <app-icon [name]="t.type === 'income' ? 'income' : 'expense'" [size]="20" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">{{ t.title }}</span>
                  <span class="block truncate text-xs opacity-70">
                    {{ t.date | date: 'MMM d., EEEE' }}@if (t.note) { · {{ t.note }}}
                  </span>
                </span>
                <span class="shrink-0 font-semibold tabular-nums" [class]="t.type === 'income' ? 'text-success' : 'text-error'">
                  {{ t.type === 'income' ? '+' : '−' }}{{ t.amountHuf | huf }}
                </span>
              </a>
            </li>
          }
        </ul>
      }
    } @else if (data.error()) {
      <div role="alert" class="alert alert-error mt-4">
        <span>{{ errorText() }}</span>
        <button type="button" class="btn btn-sm" (click)="data.reload()">Újra</button>
      </div>
    } @else {
      <div class="flex justify-center py-12"><span class="loading loading-spinner loading-lg"></span></div>
    }

    <!-- Helytartó, hogy a rögzített gombsor ne takarja a lista végét telefonon. -->
    <div class="h-16 lg:hidden" aria-hidden="true"></div>

    <!-- Fő műveletek a hüvelykujj zónájában, a dock fölött; asztalon normál gombok. -->
    <div
      class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 bg-base-200/90 px-4 py-2 backdrop-blur lg:static lg:mt-6 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
    >
      <div class="mx-auto grid max-w-3xl grid-cols-2 gap-3 lg:flex lg:justify-end">
        <a class="btn btn-error btn-lg lg:btn-md" routerLink="/szemelyes/uj" [queryParams]="{ tipus: 'kiadas', honap: month() }">
          <app-icon name="plus" [size]="20" /> Kiadás
        </a>
        <a class="btn btn-success btn-lg lg:btn-md" routerLink="/szemelyes/uj" [queryParams]="{ tipus: 'bevetel', honap: month() }">
          <app-icon name="plus" [size]="20" /> Bevétel
        </a>
      </div>
    </div>
  `,
})
export class PersonalPage {
  private readonly api = inject(PersonalApi);
  private readonly router = inject(Router);

  /** Query paraméter: `?honap=YYYY-MM`. */
  readonly honap = input<string>();
  protected readonly month = computed(() => monthOrCurrent(this.honap()));

  protected readonly data = rxResource({
    params: () => this.month(),
    stream: ({ params }) => this.api.list(params),
  });

  protected readonly balance = computed(() => {
    if (!this.data.hasValue()) return 0;
    const d = this.data.value();
    return d.incomeHuf - d.expenseHuf;
  });
  protected readonly errorText = computed(() => errorMessage(this.data.error()));

  protected changeMonth(month: string): void {
    void this.router.navigate([], { queryParams: { honap: month }, replaceUrl: true });
  }
}

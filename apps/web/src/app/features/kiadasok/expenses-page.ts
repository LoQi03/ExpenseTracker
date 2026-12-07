import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { monthSchema, todayInBudapest, type HouseholdDto, type HouseholdExpenseDto } from '@expensetracker/shared';
import { HouseholdContext } from '../../core/household/household-context';
import { errorMessage } from '../../core/http/problem';
import { Avatar } from '../../shared/ui/avatar';
import { HufPipe } from '../../shared/ui/huf.pipe';
import { Icon } from '../../shared/ui/icon';
import { MonthPicker } from '../../shared/ui/month-picker';
import { ExpensesApi, formatExpenseDate } from './expenses.api';

interface Involved {
  userId: string;
  initials: string;
  name: string;
}

/** Story 3.3: a kiválasztott háztartás havi kiadásai kártyákon, legújabb elöl. */
@Component({
  selector: 'app-expenses-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Avatar, HufPipe, Icon, MonthPicker],
  template: `
    @if (!ctx.loaded()) {
      <div class="flex justify-center py-16"><span class="loading loading-spinner loading-lg"></span></div>
    } @else if (ctx.active(); as household) {
      <div class="mb-4 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-2xl font-bold">Kiadások</h1>
          <p class="truncate text-sm opacity-70">{{ household.name }}</p>
        </div>
        <div class="flex shrink-0 gap-2">
          <a routerLink="/kiadasok/elofizetesek" class="btn btn-ghost" aria-label="Előfizetések">
            <app-icon name="repeat" [size]="18" /> <span class="hidden sm:inline">Előfizetések</span>
          </a>
          <a routerLink="/kiadasok/uj" class="btn btn-primary hidden lg:inline-flex">
            <app-icon name="plus" [size]="18" /> Új kiadás
          </a>
        </div>
      </div>

      <app-month-picker [month]="month()" (changed)="setMonth($event)" />

      <div class="my-4 flex items-baseline justify-between px-1">
        <span class="opacity-70">Havi összesen</span>
        <span class="text-2xl font-bold tabular-nums">{{ monthTotal() | huf }}</span>
      </div>

      @if (loading() && expenses().length === 0) {
        <div class="flex justify-center py-10"><span class="loading loading-spinner"></span></div>
      } @else if (error(); as e) {
        <div role="alert" class="alert alert-error">
          <span>{{ e }}</span>
          <button type="button" class="btn btn-sm" (click)="reload()">Újra</button>
        </div>
      } @else if (expenses().length === 0) {
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body items-center gap-3 p-6 text-center">
            <app-icon name="receipt" [size]="40" class="opacity-40" />
            <p>Ebben a hónapban még nincs rögzített kiadás.</p>
            <a routerLink="/kiadasok/uj" class="btn btn-primary btn-sm lg:hidden">Rögzítem az elsőt</a>
          </div>
        </div>
      } @else {
        <ul class="flex flex-col gap-3" [class.opacity-60]="loading()">
          @for (e of expenses(); track e.id) {
            <li>
              <a
                [routerLink]="['/kiadasok', e.id]"
                class="card bg-base-100 shadow-sm transition active:scale-[0.99] hover:shadow-md"
              >
                <div class="card-body flex-row items-center gap-3 p-4">
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold">{{ e.store || 'Kiadás' }}</div>
                    <div class="flex items-center gap-1 text-sm opacity-70">
                      @if (e.subscriptionId) {
                        <app-icon name="repeat" [size]="14" />
                        <span>{{ formatDate(e.date) }} · előfizetés</span>
                      } @else {
                        <span>{{ formatDate(e.date) }} · {{ e.items.length }} tétel</span>
                      }
                    </div>
                    <div class="mt-2 flex flex-wrap gap-1">
                      @for (m of involved(e, household); track m.userId) {
                        <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="24" [attr.title]="m.name" />
                      }
                    </div>
                  </div>
                  <div class="shrink-0 text-right text-lg font-bold tabular-nums">{{ e.totalHuf | huf }}</div>
                </div>
              </a>
            </li>
          }
        </ul>
      }

      <!-- Fő művelet telefonon: jobb alul, a dock fölött (hüvelykujj zóna). -->
      <a
        routerLink="/kiadasok/uj"
        class="btn btn-primary btn-lg fixed right-4 z-30 rounded-full shadow-lg lg:hidden"
        style="bottom: calc(var(--dock-h) + 1rem)"
      >
        <app-icon name="plus" /> Új kiadás
      </a>
    } @else {
      <div class="card bg-base-100 shadow-sm">
        <div class="card-body items-center gap-3 p-6 text-center">
          <app-icon name="home" [size]="40" class="opacity-40" />
          <h1 class="text-xl font-bold">Még nincs háztartásod</h1>
          <p class="opacity-70">Hozz létre egyet, vagy csatlakozz egy meghívóval, és rögzíthetitek a közös kiadásokat.</p>
          <a routerLink="/haztartasok" class="btn btn-primary">Háztartások</a>
        </div>
      </div>
    }
  `,
})
export class ExpensesPage {
  protected readonly ctx = inject(HouseholdContext);
  private readonly api = inject(ExpensesApi);
  private readonly router = inject(Router);

  /** `?honap=YYYY-MM` (route input binding). */
  readonly honap = input<string>();

  protected readonly month = computed(() => {
    const m = this.honap();
    return m && monthSchema.safeParse(m).success ? m : todayInBudapest().slice(0, 7);
  });

  protected readonly expenses = signal<HouseholdExpenseDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly monthTotal = computed(() => this.expenses().reduce((sum, e) => sum + e.totalHuf, 0));
  protected readonly formatDate = formatExpenseDate;
  private requestId = 0;

  constructor() {
    void this.ctx.ensureLoaded();
    // Háztartás- vagy hónapváltáskor újratölt.
    effect(() => {
      const household = this.ctx.active();
      const month = this.month();
      untracked(() => void this.load(household?.id ?? null, month));
    });
  }

  protected reload(): void {
    void this.load(this.ctx.active()?.id ?? null, this.month());
  }

  protected setMonth(month: string): void {
    void this.router.navigate([], { queryParams: { honap: month }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Az érintett tagok (bármely tételnél megjelölve), a háztartás tagsorrendjében. */
  protected involved(e: HouseholdExpenseDto, household: HouseholdDto): Involved[] {
    const ids = new Set(e.items.flatMap((i) => i.purchasedBy));
    const known = household.members.filter((m) => ids.has(m.userId));
    const unknown = [...ids].filter((id) => !known.some((m) => m.userId === id));
    return [
      ...known.map((m) => ({ userId: m.userId, initials: m.initials, name: m.name })),
      ...unknown.map((id) => ({ userId: id, initials: '?', name: 'Ismeretlen tag' })),
    ];
  }

  private async load(householdId: string | null, month: string): Promise<void> {
    const id = ++this.requestId;
    this.error.set(null);
    if (!householdId) {
      this.expenses.set([]);
      return;
    }
    this.loading.set(true);
    try {
      const list = await this.api.listMonth(householdId, month);
      if (id === this.requestId) this.expenses.set(list);
    } catch (e) {
      if (id === this.requestId) {
        this.expenses.set([]);
        this.error.set(errorMessage(e));
      }
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }
}

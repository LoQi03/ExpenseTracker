import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { HouseholdDto, SubscriptionDto } from '@expensetracker/shared';
import { HouseholdContext } from '../../core/household/household-context';
import { errorMessage } from '../../core/http/problem';
import { Avatar } from '../../shared/ui/avatar';
import { HufPipe } from '../../shared/ui/huf.pipe';
import { Icon } from '../../shared/ui/icon';
import { formatLongDate, intervalLabel, SubscriptionsApi } from './subscriptions.api';

/** Előfizetések: a kiválasztott háztartás ismétlődő kiadásai. */
@Component({
  selector: 'app-subscriptions-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Avatar, HufPipe, Icon],
  template: `
    <a routerLink="/kiadasok" class="btn btn-ghost btn-sm -ml-2 mb-2 min-h-11">
      <app-icon name="arrow-left" [size]="18" /> Kiadások
    </a>

    @if (!ctx.loaded()) {
      <div class="flex justify-center py-16"><span class="loading loading-spinner loading-lg"></span></div>
    } @else if (ctx.active(); as household) {
      <div class="mb-4 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h1 class="text-2xl font-bold">Előfizetések</h1>
          <p class="truncate text-sm opacity-70">{{ household.name }}</p>
        </div>
        <a routerLink="/kiadasok/elofizetesek/uj" class="btn btn-primary hidden lg:inline-flex">
          <app-icon name="plus" [size]="18" /> Új előfizetés
        </a>
      </div>

      <p class="mb-4 px-1 text-sm opacity-70">
        A fizetési napokon az előfizetés magától bekerül a kiadások közé, a megjelölt tagok között elosztva.
      </p>

      @if (running().length) {
        <div class="mb-4 flex items-baseline justify-between px-1">
          <span class="opacity-70">Havonta átlagosan</span>
          <span class="text-2xl font-bold tabular-nums">{{ monthlyTotal() | huf }}</span>
        </div>
      }

      @if (loading() && subscriptions().length === 0) {
        <div class="flex justify-center py-10"><span class="loading loading-spinner"></span></div>
      } @else if (error(); as e) {
        <div role="alert" class="alert alert-error">
          <span>{{ e }}</span>
          <button type="button" class="btn btn-sm" (click)="reload()">Újra</button>
        </div>
      } @else if (subscriptions().length === 0) {
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body items-center gap-3 p-6 text-center">
            <app-icon name="repeat" [size]="40" class="opacity-40" />
            <p>Még nincs előfizetés. Vedd fel pl. a Netflixet, az internetet vagy a biztosítást.</p>
            <a routerLink="/kiadasok/elofizetesek/uj" class="btn btn-primary btn-sm lg:hidden">Felveszem az elsőt</a>
          </div>
        </div>
      } @else {
        <ul class="flex flex-col gap-3">
          @for (s of subscriptions(); track s.id) {
            <li>
              <a
                [routerLink]="['/kiadasok/elofizetesek', s.id]"
                class="card bg-base-100 shadow-sm transition active:scale-[0.99] hover:shadow-md"
                [class.opacity-60]="!s.nextDueDate"
              >
                <div class="card-body flex-row items-center gap-3 p-4">
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-semibold">{{ s.name }}</div>
                    <div class="text-sm opacity-70">
                      @if (s.nextDueDate) {
                        Következő: {{ formatDate(s.nextDueDate) }}
                      } @else {
                        Lejárt{{ s.endDate ? ' (' + formatDate(s.endDate) + ')' : '' }}
                      }
                    </div>
                    <div class="mt-2 flex flex-wrap gap-1">
                      @for (m of membersOf(s, household); track m.userId) {
                        <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="24" [attr.title]="m.name" />
                      }
                    </div>
                  </div>
                  <div class="shrink-0 text-right">
                    <div class="text-lg font-bold tabular-nums">{{ s.amountHuf | huf }}</div>
                    <div class="text-sm opacity-70">{{ interval(s.intervalMonths) }}</div>
                  </div>
                </div>
              </a>
            </li>
          }
        </ul>
      }

      <a
        routerLink="/kiadasok/elofizetesek/uj"
        class="btn btn-primary btn-lg fixed right-4 z-30 rounded-full shadow-lg lg:hidden"
        style="bottom: calc(var(--dock-h) + 1rem)"
      >
        <app-icon name="plus" /> Új előfizetés
      </a>
    } @else {
      <div class="alert">
        <span>Előbb válassz vagy hozz létre háztartást.</span>
        <a routerLink="/haztartasok" class="btn btn-sm btn-primary">Háztartások</a>
      </div>
    }
  `,
})
export class SubscriptionsPage {
  protected readonly ctx = inject(HouseholdContext);
  private readonly api = inject(SubscriptionsApi);

  protected readonly subscriptions = signal<SubscriptionDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly running = computed(() => this.subscriptions().filter((s) => s.nextDueDate !== null));
  protected readonly monthlyTotal = computed(() => this.running().reduce((sum, s) => sum + s.monthlyCostHuf, 0));
  protected readonly formatDate = formatLongDate;
  protected readonly interval = intervalLabel;
  private requestId = 0;

  constructor() {
    void this.ctx.ensureLoaded();
    effect(() => {
      const household = this.ctx.active();
      untracked(() => void this.load(household?.id ?? null));
    });
  }

  protected reload(): void {
    void this.load(this.ctx.active()?.id ?? null);
  }

  protected membersOf(s: SubscriptionDto, household: HouseholdDto) {
    return s.sharedBy.map(
      (id) => household.members.find((m) => m.userId === id) ?? { userId: id, initials: '?', name: 'Ismeretlen tag' },
    );
  }

  private async load(householdId: string | null): Promise<void> {
    const id = ++this.requestId;
    this.error.set(null);
    if (!householdId) {
      this.subscriptions.set([]);
      return;
    }
    this.loading.set(true);
    try {
      const list = await this.api.list(householdId);
      // Futók elöl, a lejártak a végén.
      list.sort((a, b) => Number(a.nextDueDate === null) - Number(b.nextDueDate === null));
      if (id === this.requestId) this.subscriptions.set(list);
    } catch (e) {
      if (id === this.requestId) {
        this.subscriptions.set([]);
        this.error.set(errorMessage(e));
      }
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }
}

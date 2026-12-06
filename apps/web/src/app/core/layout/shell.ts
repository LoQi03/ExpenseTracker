import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';
import { AuthService } from '../auth/auth.service';
import { PwaService } from '../pwa/pwa.service';
import { HouseholdSwitcher } from './household-switcher';
import { NAV_ITEMS } from './nav-items';

/**
 * Story 1.2, AD-10, INV-7: mobil-first keret. Telefonon felső sáv + alsó `dock`,
 * 1024 px felett bal oldali menü (`drawer` mindig nyitva) ugyanazokkal a pontokkal.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Avatar, HouseholdSwitcher],
  template: `
    <div class="drawer lg:drawer-open min-h-dvh">
      <input id="nav-drawer" type="checkbox" class="drawer-toggle" aria-hidden="true" tabindex="-1" />
      <div class="drawer-content app-page flex flex-col bg-base-200">
        <!--
          iPhone PWA: a fejléc a státuszsáv alá is benyúlik (viewport-fit=cover), egyszínű, és fixed:
          az iOS a rögzített felső elem színéből színezi a státuszsávot; a sticky + átlátszó sáv homályos átmenetet adott.
        -->
        <header
          class="navbar pt-[calc(env(safe-area-inset-top)+var(--header-gap))] fixed inset-x-0 top-0 z-30 h-[var(--header-h)] min-h-0 bg-[#0f766e] px-3 pb-0 text-white lg:hidden"
        >
          <!-- Belépve a logó nem kell; aloldalon visszagomb, a fő menüpontokon semmi. -->
          @if (isSubPage()) {
            <button type="button" class="btn btn-ghost btn-square text-inherit hover:border-transparent hover:bg-black/10 hover:shadow-none active:bg-black/15" aria-label="Vissza" (click)="back()">
              <app-icon name="arrow-left" />
            </button>
          }
          <div class="min-w-0 flex-1">
            <app-household-switcher />
          </div>
          @if (auth.user(); as user) {
            <!-- Sima link, nem btn: a btn hover/fókusz háttere vastag sötét gyűrűt rajzolt az avatar köré. -->
            <a
              routerLink="/profil"
              aria-label="Profil"
              class="flex size-11 items-center justify-center rounded-full transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <app-avatar [initials]="user.initials" [colorKey]="user.id" [size]="34" />
            </a>
          }
        </header>
        <!-- A fixed fejléc helye a tartalom tetején. -->
        <div aria-hidden="true" class="h-[var(--header-h)] shrink-0 lg:hidden"></div>

        @if (!pwa.online()) {
          <div role="status" class="alert alert-warning rounded-none py-2 text-sm">
            <app-icon name="offline" [size]="18" />
            <span>Nincs kapcsolat. Az adatok rögzítéséhez internet kell.</span>
          </div>
        }

        <main class="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-4 lg:pb-8 lg:pt-8">
          <router-outlet />
        </main>

        <!-- Alsó navigáció telefonon (hüvelykujj zóna). -->
        <nav class="dock dock-md z-20 border-t border-base-300 bg-base-100 lg:hidden" aria-label="Fő menü">
          @for (item of nav; track item.path) {
            <a [routerLink]="item.path" routerLinkActive="dock-active text-primary" [attr.aria-label]="item.label">
              <app-icon [name]="item.icon" />
              <span class="dock-label">{{ item.label }}</span>
            </a>
          }
        </nav>
      </div>

      <!-- Oldalsó menü asztalon. -->
      <aside class="drawer-side z-30">
        <label for="nav-drawer" aria-label="Menü bezárása" class="drawer-overlay"></label>
        <div class="flex min-h-full w-64 flex-col bg-base-100 p-4">
          <a routerLink="/" class="mb-6 flex items-center gap-3 px-2">
            <img src="brand/logo.svg" alt="" width="40" height="40" class="rounded-xl" />
            <span class="text-lg font-semibold">ExpenseTracker</span>
          </a>
          <div class="mb-4 rounded-box bg-base-200 p-1">
            <app-household-switcher />
          </div>
          <ul class="menu w-full gap-1 p-0 text-base">
            @for (item of nav; track item.path) {
              <li>
                <a [routerLink]="item.path" routerLinkActive="menu-active">
                  <app-icon [name]="item.icon" [size]="20" />
                  {{ item.label }}
                </a>
              </li>
            }
          </ul>
          @if (auth.user(); as user) {
            <div class="mt-auto flex items-center gap-3 rounded-box bg-base-200 p-3">
              <app-avatar [initials]="user.initials" [colorKey]="user.id" [size]="36" />
              <div class="min-w-0 flex-1">
                <div class="truncate font-medium">{{ user.name }}</div>
                <div class="truncate text-xs opacity-70">{{ user.email }}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-sm btn-square" (click)="auth.logout()" aria-label="Kijelentkezés">
                <app-icon name="logout" [size]="18" />
              </button>
            </div>
          }
        </div>
      </aside>
    </div>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly pwa = inject(PwaService);
  protected readonly nav = NAV_ITEMS;

  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Fő menüpont (dock) vagy aloldal, pl. /kiadasok/uj, /haztartasok/:id. */
  protected readonly isSubPage = computed(() => {
    const path = this.url().split(/[?#]/)[0]!;
    return !this.nav.some((item) => item.path === path);
  });
  /** Ha az appon belül jöttünk ide, vissza; különben (pl. megnyitott link) a szülő oldalra. */
  private navigations = 0;

  constructor() {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.navigations++);
  }

  protected back(): void {
    if (this.navigations > 1) {
      this.location.back();
      return;
    }
    const path = this.url().split(/[?#]/)[0]!;
    void this.router.navigateByUrl(path.slice(0, path.lastIndexOf('/')) || '/');
  }
}

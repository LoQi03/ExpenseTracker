import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon';
import { HouseholdContext } from '../household/household-context';

/** Story 2.2: a fejlécből elérhető háztartás-választó (több háztartásnál), és link a Háztartásaim oldalra. */
@Component({
  selector: 'app-household-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <div class="dropdown" [class.dropdown-end]="alignEnd">
      <button
        type="button"
        tabindex="0"
        class="btn btn-ghost h-auto min-h-11 text-inherit hover:border-transparent hover:bg-black/10 hover:shadow-none active:bg-black/15 max-w-[60vw] justify-start gap-1 px-2 text-left normal-case"
        aria-label="Háztartás választása"
      >
        <app-icon name="home" [size]="18" />
        <span class="truncate font-semibold">{{ ctx.active()?.name ?? 'Nincs háztartás' }}</span>
        <app-icon name="chevron-down" [size]="16" />
      </button>
      <ul tabindex="0" class="menu dropdown-content z-40 mt-2 w-72 rounded-box bg-base-100 p-2 text-base-content shadow-lg">
        @for (h of ctx.households(); track h.id) {
          <li>
            <button type="button" [class.menu-active]="h.id === ctx.active()?.id" (click)="choose(h.id)">
              <span class="flex-1 truncate">{{ h.name }}</span>
              <span class="text-xs opacity-60">{{ h.members.length }} tag</span>
            </button>
          </li>
        }
        <li class="mt-1 border-t border-base-200 pt-1">
          <a routerLink="/haztartasok" (click)="close()"><app-icon name="users" [size]="18" /> Háztartásaim</a>
        </li>
      </ul>
    </div>
  `,
})
export class HouseholdSwitcher {
  protected readonly ctx = inject(HouseholdContext);
  private readonly router = inject(Router);
  protected readonly alignEnd = false;

  protected choose(id: string): void {
    this.ctx.select(id);
    this.close();
    if (!this.router.url.startsWith('/kiadasok')) void this.router.navigateByUrl('/kiadasok');
  }

  /** A daisyUI dropdown fókuszra nyílik; a fókusz elvétele bezárja. */
  protected close(): void {
    (document.activeElement as HTMLElement | null)?.blur();
  }
}

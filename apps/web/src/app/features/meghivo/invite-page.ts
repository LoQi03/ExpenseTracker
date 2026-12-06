import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { InvitePreviewDto } from '@expensetracker/shared';
import { AuthService } from '../../core/auth/auth.service';
import { HouseholdContext } from '../../core/household/household-context';
import { errorMessage, problemOf } from '../../core/http/problem';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { AuthLayout } from '../auth/auth-layout';
import { HouseholdsApi } from '../haztartas/households.api';

/**
 * Story 2.3, AD-5: a meghívó link oldala, a kereten kívül, bejelentkezés nélkül is.
 * Kijelentkezve belépésre / regisztrációra visz, majd a returnUrl ide hoz vissza.
 */
@Component({
  selector: 'app-invite-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AuthLayout, Icon],
  template: `
    <app-auth-layout heading="Meghívó">
      @if (loading()) {
        <div class="flex justify-center py-6"><span class="loading loading-spinner loading-lg"></span></div>
      } @else if (invalidReason(); as reason) {
        <div role="alert" class="alert alert-warning alert-soft flex-col items-start gap-1">
          <span class="font-semibold">{{ reason }}</span>
          @if (preview(); as p) {
            <span class="text-sm">A(z) „{{ p.householdName }}” háztartáshoz kérj új linket a tulajdonostól.</span>
          } @else {
            <span class="text-sm">Ellenőrizd, hogy a teljes linket nyitottad-e meg, vagy kérj újat.</span>
          }
        </div>
        <a routerLink="/" class="btn btn-ghost w-full">Tovább az apphoz</a>
      } @else if (preview(); as p) {
        <div class="flex flex-col items-center gap-2 py-2 text-center">
          <app-icon name="users" [size]="40" class="text-primary" />
          <p class="text-sm opacity-80">Meghívtak a következő háztartásba:</p>
          <p class="text-xl font-bold break-words">{{ p.householdName }}</p>
          <p class="text-sm opacity-70">{{ p.memberCount }} tag</p>
        </div>
        @if (auth.isLoggedIn()) {
          <button type="button" class="btn btn-primary btn-lg w-full" [disabled]="busy()" (click)="accept()">
            @if (busy()) {<span class="loading loading-spinner"></span>}
            Csatlakozás
          </button>
          <p class="text-center text-xs opacity-70">Bejelentkezve: {{ auth.user()?.name }}</p>
        } @else {
          <p class="text-center text-sm">A csatlakozáshoz lépj be, vagy hozz létre fiókot. Utána ide térsz vissza.</p>
          <a routerLink="/belepes" [queryParams]="{ returnUrl: here() }" class="btn btn-primary btn-lg w-full">Belépés</a>
          <a routerLink="/regisztracio" [queryParams]="{ returnUrl: here() }" class="btn btn-outline btn-lg w-full">Regisztráció</a>
        }
      }
    </app-auth-layout>
  `,
})
export class InvitePage {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(HouseholdsApi);
  private readonly ctx = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route paraméter (withComponentInputBinding). */
  readonly token = input.required<string>();

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly preview = signal<InvitePreviewDto | null>(null);
  private readonly error = signal<string | null>(null);

  protected readonly here = computed(() => `/meghivo/${this.token()}`);
  /** INV-4: lejárt, visszavont vagy ismeretlen link – csatlakozás nincs. */
  protected readonly invalidReason = computed(() => {
    const p = this.preview();
    return this.error() ?? (p && !p.valid ? (p.reason ?? 'A meghívó már nem érvényes') : null);
  });

  constructor() {
    effect(() => {
      const token = this.token();
      untracked(() => this.load(token));
    });
  }

  private load(token: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.preview.set(null);
    this.api.previewInvite(token).subscribe({
      next: (p) => {
        this.preview.set(p);
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.error.set(errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  protected accept(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.acceptInvite(this.token()).subscribe({
      next: async (h) => {
        try {
          await this.ctx.reload();
        } catch {
          this.ctx.upsert(h);
        }
        this.ctx.select(h.id);
        this.toast.success(`Csatlakoztál: ${h.name}`);
        void this.router.navigateByUrl('/kiadasok', { replaceUrl: true });
      },
      error: (e: unknown) => {
        this.busy.set(false);
        // Közben lejárt vagy visszavonták: az oldal az okot mutatja.
        if (e instanceof HttpErrorResponse && (e.status === 404 || e.status === 410)) {
          this.error.set(problemOf(e)?.title ?? errorMessage(e));
        } else {
          this.toast.error(errorMessage(e));
        }
      },
    });
  }
}

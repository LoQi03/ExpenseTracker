import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { HouseholdDto, HouseholdMemberDto, InviteDto } from '@expensetracker/shared';
import type { Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HouseholdContext } from '../../core/household/household-context';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { Avatar } from '../../shared/ui/avatar';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { HouseholdsApi } from './households.api';

/** Megerősítést kérő művelet (kilépés, eltávolítás, törlés) a közös dialógushoz. */
interface PendingConfirm {
  title: string;
  text: string;
  confirmLabel: string;
  run: () => Observable<unknown>;
  done: (result: unknown) => void;
}

const expiryFormat = new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Story 2.3, 2.4: háztartás beállításai – név, tagok, meghívó linkek, kilépés, törlés. */
@Component({
  selector: 'app-household-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Avatar, Icon, FieldError],
  template: `
    <a routerLink="/haztartasok" class="btn btn-ghost btn-sm -ml-2 mb-2 min-h-11">
      <app-icon name="arrow-left" [size]="18" /> Háztartásaim
    </a>

    @if (loadError(); as e) {
      <div role="alert" class="alert alert-error alert-soft">{{ e }}</div>
    } @else if (household(); as h) {
      <h1 class="mb-4 truncate text-2xl font-bold">{{ h.name }}</h1>

      <div class="flex flex-col gap-4">
        @if (isOwner()) {
          <form class="card bg-base-100 shadow-sm" [formGroup]="renameForm" (ngSubmit)="rename()" novalidate>
            <div class="card-body gap-3 p-4">
              <h2 class="card-title text-lg">Név</h2>
              <fieldset class="fieldset">
                <label class="fieldset-legend sr-only" for="household-name">Háztartás neve</label>
                <input id="household-name" class="input w-full" formControlName="name" maxlength="60" autocomplete="off" />
                <app-field-error [control]="renameForm.controls.name" />
              </fieldset>
              <button type="submit" class="btn btn-primary w-full sm:w-auto sm:self-end" [disabled]="busy()">Mentés</button>
            </div>
          </form>
        }

        <section class="card bg-base-100 shadow-sm">
          <div class="card-body gap-2 p-4">
            <h2 class="card-title text-lg">Tagok ({{ activeMembers().length }})</h2>
            <ul class="flex flex-col">
              @for (m of activeMembers(); track m.userId) {
                <li class="flex min-h-14 items-center gap-3 border-b border-base-200 py-2 last:border-b-0">
                  <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="40" />
                  <div class="min-w-0 flex-1">
                    <div class="truncate font-medium">
                      {{ m.name }}
                      @if (m.userId === meId()) {<span class="text-sm opacity-60">(te)</span>}
                    </div>
                    <span class="badge badge-sm" [class.badge-primary]="m.role === 'owner'" [class.badge-ghost]="m.role !== 'owner'">
                      {{ m.role === 'owner' ? 'Tulajdonos' : 'Tag' }}
                    </span>
                  </div>
                  @if (isOwner() && m.userId !== meId()) {
                    <div class="dropdown dropdown-end">
                      <button type="button" tabindex="0" class="btn btn-ghost btn-square min-h-11 min-w-11" [attr.aria-label]="m.name + ' kezelése'">
                        <app-icon name="settings" [size]="20" />
                      </button>
                      <ul tabindex="0" class="menu dropdown-content z-30 w-60 rounded-box bg-base-100 p-2 shadow-lg">
                        <li>
                          @if (m.role === 'owner') {
                            <button type="button" class="min-h-11" (click)="setRole(m, 'member')">Tulajdonosi jog elvétele</button>
                          } @else {
                            <button type="button" class="min-h-11" (click)="setRole(m, 'owner')">Tulajdonossá tétel</button>
                          }
                        </li>
                        <li>
                          <button type="button" class="min-h-11 text-error" (click)="confirmRemoveMember(m)">
                            <app-icon name="trash" [size]="18" /> Eltávolítás
                          </button>
                        </li>
                      </ul>
                    </div>
                  }
                </li>
              }
            </ul>
          </div>
        </section>

        @if (isOwner()) {
          <section class="card bg-base-100 shadow-sm">
            <div class="card-body gap-3 p-4">
              <h2 class="card-title text-lg">Meghívás</h2>
              <p class="text-sm opacity-80">
                A link 7 napig érvényes, és bárki csatlakozhat vele, akinek elküldöd. Ha rossz helyre került, vond vissza.
              </p>
              <button type="button" class="btn btn-primary w-full sm:w-auto sm:self-start" [disabled]="inviting()" (click)="invite()">
                @if (inviting()) {<span class="loading loading-spinner"></span>} @else {<app-icon name="share" [size]="18" />}
                Meghívó link
              </button>
              @if (invites().length > 0) {
                <h3 class="mt-2 text-sm font-semibold opacity-80">Aktív linkek</h3>
                <ul class="flex flex-col">
                  @for (i of invites(); track i.id) {
                    <li class="flex min-h-12 items-center gap-3 border-b border-base-200 py-1 last:border-b-0">
                      <app-icon name="link" [size]="18" class="opacity-60" />
                      <span class="flex-1 text-sm">Lejár: {{ formatExpiry(i.expiresAt) }}</span>
                      <button type="button" class="btn btn-ghost btn-sm min-h-11 text-error" (click)="revoke(i)">Visszavonás</button>
                    </li>
                  }
                </ul>
              }
            </div>
          </section>
        }

        <section class="card bg-base-100 shadow-sm">
          <div class="card-body gap-3 p-4">
            <button type="button" class="btn btn-outline btn-error w-full" (click)="confirmLeave()">
              <app-icon name="logout" [size]="18" /> Kilépés a háztartásból
            </button>
            @if (isOwner()) {
              <button type="button" class="btn btn-error w-full" (click)="confirmDelete()">
                <app-icon name="trash" [size]="18" /> Háztartás törlése
              </button>
            }
          </div>
        </section>
      </div>
    } @else {
      <div class="flex justify-center py-12"><span class="loading loading-spinner loading-lg"></span></div>
    }

    <dialog #confirmDialog class="modal modal-bottom sm:modal-middle" (close)="pending.set(null)">
      @if (pending(); as p) {
        <div class="modal-box flex flex-col gap-3">
          <h3 class="text-lg font-bold">{{ p.title }}</h3>
          <p class="text-sm">{{ p.text }}</p>
          <div class="modal-action mt-2 flex-col-reverse gap-2 sm:flex-row">
            <button type="button" class="btn btn-ghost w-full sm:w-auto" (click)="closeConfirm()">Mégse</button>
            <button type="button" class="btn btn-error w-full sm:w-auto" [disabled]="busy()" (click)="runConfirm(p)">
              @if (busy()) {<span class="loading loading-spinner"></span>}
              {{ p.confirmLabel }}
            </button>
          </div>
        </div>
      }
      <form method="dialog" class="modal-backdrop"><button aria-label="Bezárás">bezárás</button></form>
    </dialog>
  `,
})
export class HouseholdSettingsPage {
  private readonly api = inject(HouseholdsApi);
  private readonly ctx = inject(HouseholdContext);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route paraméter (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly household = signal<HouseholdDto | null>(null);
  protected readonly invites = signal<InviteDto[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly inviting = signal(false);
  protected readonly pending = signal<PendingConfirm | null>(null);

  protected readonly meId = computed(() => this.auth.user()?.id ?? '');
  protected readonly isOwner = computed(() => this.household()?.myRole === 'owner');
  protected readonly activeMembers = computed(() => this.household()?.members.filter((m) => m.active) ?? []);

  private readonly confirmDialog = viewChild.required<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly renameForm = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  protected formatExpiry(iso: string): string {
    return expiryFormat.format(new Date(iso));
  }

  private load(id: string): void {
    this.household.set(null);
    this.loadError.set(null);
    this.invites.set([]);
    this.api.get(id).subscribe({
      next: (h) => {
        this.apply(h);
        if (h.myRole === 'owner') this.loadInvites();
      },
      error: (e: unknown) => this.loadError.set(errorMessage(e)),
    });
  }

  private loadInvites(): void {
    this.api.listInvites(this.id()).subscribe({
      next: (list) => this.invites.set(list),
      error: (e: unknown) => this.toast.error(errorMessage(e)),
    });
  }

  /** A helyi állapot és a Háztartásaim lista (fejléc választó) együtt frissül. */
  private apply(h: HouseholdDto): void {
    this.household.set(h);
    this.renameForm.setValue({ name: h.name });
    this.ctx.upsert(h);
  }

  protected rename(): void {
    this.renameForm.markAllAsTouched();
    if (this.renameForm.invalid || this.busy()) return;
    this.busy.set(true);
    this.api.rename(this.id(), this.renameForm.getRawValue().name.trim()).subscribe({
      next: (h) => {
        this.apply(h);
        this.toast.success('Mentve.');
        this.busy.set(false);
      },
      error: (e: unknown) => {
        if (!applyServerErrors(this.renameForm, e)) this.toast.error(errorMessage(e));
        this.busy.set(false);
      },
    });
  }

  protected setRole(m: HouseholdMemberDto, role: 'owner' | 'member'): void {
    this.blurMenu();
    this.api.setRole(this.id(), m.userId, role).subscribe({
      next: (h) => {
        this.apply(h);
        this.toast.success(role === 'owner' ? `${m.name} tulajdonos lett.` : `${m.name} már nem tulajdonos.`);
      },
      error: (e: unknown) => this.toast.error(errorMessage(e)),
    });
  }

  protected confirmRemoveMember(m: HouseholdMemberDto): void {
    this.blurMenu();
    this.ask({
      title: `${m.name} eltávolítása`,
      text: 'Nem fér hozzá többé a háztartáshoz. A korábbi tételei megmaradnak a nevével.',
      confirmLabel: 'Eltávolítás',
      run: () => this.api.removeMember(this.id(), m.userId),
      done: (h) => {
        this.apply(h as HouseholdDto);
        this.toast.success(`${m.name} eltávolítva.`);
      },
    });
  }

  protected confirmLeave(): void {
    const h = this.household();
    if (!h) return;
    this.ask({
      title: 'Kilépés a háztartásból',
      text: `A(z) „${h.name}” eltűnik a Háztartásaim listádból. Csak új meghívóval léphetsz vissza.`,
      confirmLabel: 'Kilépés',
      run: () => this.api.removeMember(h.id, this.meId()),
      done: () => this.leaveTo(h.id, `Kiléptél: ${h.name}`),
    });
  }

  protected confirmDelete(): void {
    const h = this.household();
    if (!h) return;
    this.ask({
      title: 'Háztartás törlése',
      text: `A(z) „${h.name}” minden tagnál eltűnik a kiadásaival együtt. Ez nem vonható vissza.`,
      confirmLabel: 'Végleges törlés',
      run: () => this.api.remove(h.id),
      done: () => this.leaveTo(h.id, `Törölve: ${h.name}`),
    });
  }

  private leaveTo(id: string, message: string): void {
    this.ctx.remove(id);
    this.toast.success(message);
    void this.router.navigateByUrl('/haztartasok', { replaceUrl: true });
  }

  private ask(p: PendingConfirm): void {
    this.pending.set(p);
    this.confirmDialog().nativeElement.showModal();
  }

  protected closeConfirm(): void {
    this.confirmDialog().nativeElement.close();
  }

  protected runConfirm(p: PendingConfirm): void {
    if (this.busy()) return;
    this.busy.set(true);
    p.run().subscribe({
      next: (result) => {
        this.busy.set(false);
        this.closeConfirm();
        p.done(result);
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.closeConfirm();
        this.toast.error(errorMessage(e));
      },
    });
  }

  /** Story 2.3: a telefon megosztó menüje, ha van; különben vágólap. */
  protected invite(): void {
    const h = this.household();
    if (!h || this.inviting()) return;
    this.inviting.set(true);
    this.api.createInvite(h.id).subscribe({
      next: async (inv) => {
        this.invites.update((list) => [inv, ...list]);
        this.inviting.set(false);
        await this.share(h.name, inv.url!);
      },
      error: (e: unknown) => {
        this.inviting.set(false);
        this.toast.error(errorMessage(e));
      },
    });
  }

  private async share(name: string, url: string): Promise<void> {
    const data = { title: 'Meghívó – ExpenseTracker', text: `Csatlakozz a(z) „${name}” háztartáshoz az ExpenseTrackerben!`, url };
    if (typeof navigator.share === 'function' && (navigator.canShare?.(data) ?? true)) {
      try {
        await navigator.share(data);
        return;
      } catch (e) {
        // A felhasználó bezárta a menüt: nem hiba, a link a listában marad.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.toast.success('A meghívó link a vágólapra került.');
    } catch {
      // Vágólap sem érhető el (pl. nem biztonságos kapcsolat): legalább megmutatjuk.
      this.toast.show(`Meghívó link: ${url}`, 'info', { sticky: true });
    }
  }

  protected revoke(i: InviteDto): void {
    this.api.revokeInvite(this.id(), i.id).subscribe({
      next: () => {
        this.invites.update((list) => list.filter((x) => x.id !== i.id));
        this.toast.success('A link visszavonva.');
      },
      error: (e: unknown) => this.toast.error(errorMessage(e)),
    });
  }

  /** A daisyUI dropdown fókuszra nyílik; a fókusz elvétele bezárja. */
  private blurMenu(): void {
    (document.activeElement as HTMLElement | null)?.blur();
  }
}

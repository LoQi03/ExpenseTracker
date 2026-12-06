import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { HouseholdDto } from '@expensetracker/shared';
import { HouseholdContext } from '../../core/household/household-context';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { Avatar } from '../../shared/ui/avatar';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { HouseholdsApi } from './households.api';

/** Story 2.1, 2.2: Háztartásaim – kártyák, váltás egy érintéssel, új háztartás alsó lapon. */
@Component({
  selector: 'app-households-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Avatar, Icon, FieldError],
  template: `
    <div class="mb-4 flex items-center justify-between gap-2">
      <h1 class="text-2xl font-bold">Háztartásaim</h1>
      @if (ctx.households().length > 0) {
        <button type="button" class="btn btn-primary hidden sm:inline-flex" (click)="openCreate()">
          <app-icon name="plus" [size]="18" /> Új háztartás
        </button>
      }
    </div>

    @if (!ctx.loaded()) {
      <div class="flex justify-center py-12"><span class="loading loading-spinner loading-lg"></span></div>
    } @else if (ctx.households().length === 0) {
      <div class="card bg-base-100 shadow-sm">
        <div class="card-body items-center gap-3 p-6 text-center">
          <app-icon name="home" [size]="48" class="text-primary" />
          <h2 class="card-title">Még nincs háztartásod</h2>
          <p class="text-sm opacity-80">
            Hozz létre egyet, és hívd meg a többieket egy linkkel. Ha valaki már meghívott, nyisd meg a tőle kapott
            meghívó linket, és azzal csatlakozhatsz.
          </p>
          <button type="button" class="btn btn-primary btn-lg mt-2 w-full sm:w-auto" (click)="openCreate()">
            <app-icon name="plus" [size]="18" /> Új háztartás
          </button>
        </div>
      </div>
    } @else {
      <ul class="flex flex-col gap-3">
        @for (h of ctx.households(); track h.id) {
          <li class="card bg-base-100 shadow-sm" [class.ring-2]="h.id === ctx.active()?.id" [class.ring-primary]="h.id === ctx.active()?.id">
            <div class="flex items-stretch">
              <button
                type="button"
                class="flex min-h-16 min-w-0 flex-1 flex-col gap-2 rounded-l-box p-4 text-left hover:bg-base-200 focus-visible:bg-base-200"
                (click)="open(h)"
              >
                <span class="flex items-center gap-2">
                  <span class="truncate text-lg font-semibold">{{ h.name }}</span>
                  @if (h.id === ctx.active()?.id) {
                    <span class="badge badge-primary badge-sm shrink-0">Aktív</span>
                  }
                </span>
                <span class="flex items-center gap-2">
                  <span class="avatar-group -space-x-3">
                    @for (m of activeMembers(h).slice(0, 5); track m.userId) {
                      <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="32" />
                    }
                  </span>
                  @if (activeMembers(h).length > 5) {
                    <span class="text-xs opacity-70">+{{ activeMembers(h).length - 5 }}</span>
                  }
                  <span class="ml-auto text-sm opacity-70">{{ h.myRole === 'owner' ? 'Tulajdonos' : 'Tag' }}</span>
                </span>
              </button>
              <a
                class="btn btn-ghost h-auto min-h-11 min-w-12 rounded-l-none rounded-r-box border-0 border-l border-base-200"
                [routerLink]="['/haztartasok', h.id]"
                [attr.aria-label]="h.name + ' beállításai'"
              >
                <app-icon name="settings" [size]="20" />
              </a>
            </div>
          </li>
        }
      </ul>
      <!-- Fő művelet telefonon a hüvelykujj zónájában (INV-7). -->
      <button type="button" class="btn btn-primary btn-lg mt-6 w-full sm:hidden" (click)="openCreate()">
        <app-icon name="plus" [size]="18" /> Új háztartás
      </button>
    }

    <dialog #createDialog class="modal modal-bottom sm:modal-middle" (close)="form.reset()">
      <form class="modal-box flex flex-col gap-3" [formGroup]="form" (ngSubmit)="create()" novalidate>
        <h3 class="text-lg font-bold">Új háztartás</h3>
        <fieldset class="fieldset">
          <label class="fieldset-legend" for="household-name">Név</label>
          <input
            id="household-name"
            class="input w-full"
            formControlName="name"
            placeholder="pl. Kossuth utca"
            maxlength="60"
            autocomplete="off"
          />
          <app-field-error [control]="form.controls.name" />
        </fieldset>
        <div class="modal-action mt-2 flex-col-reverse gap-2 sm:flex-row">
          <button type="button" class="btn btn-ghost w-full sm:w-auto" (click)="dialog().nativeElement.close()">Mégse</button>
          <button type="submit" class="btn btn-primary w-full sm:w-auto" [disabled]="busy()">
            @if (busy()) {<span class="loading loading-spinner"></span>}
            Létrehozás
          </button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button aria-label="Bezárás">bezárás</button></form>
    </dialog>
  `,
})
export class HouseholdsPage {
  protected readonly ctx = inject(HouseholdContext);
  private readonly api = inject(HouseholdsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('createDialog');
  protected readonly busy = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(60)]],
  });

  constructor() {
    void this.ctx.ensureLoaded().catch((e: unknown) => this.toast.error(errorMessage(e)));
  }

  protected activeMembers(h: HouseholdDto) {
    return h.members.filter((m) => m.active);
  }

  protected open(h: HouseholdDto): void {
    this.ctx.select(h.id);
    void this.router.navigateByUrl('/kiadasok');
  }

  protected openCreate(): void {
    this.form.reset();
    this.dialog().nativeElement.showModal();
  }

  protected create(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.api.create({ name: this.form.getRawValue().name.trim() }).subscribe({
      next: (h) => {
        this.ctx.upsert(h);
        this.ctx.select(h.id);
        this.busy.set(false);
        this.dialog().nativeElement.close();
        this.toast.success(`Létrejött: ${h.name}`);
      },
      error: (e: unknown) => {
        if (!applyServerErrors(this.form, e)) this.toast.error(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}

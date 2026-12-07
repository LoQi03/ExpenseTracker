import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  splitEvenly,
  todayInBudapest,
  type HouseholdMemberDto,
  type SubscriptionRequest,
} from '@expensetracker/shared';
import { map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HouseholdContext } from '../../core/household/household-context';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { Avatar } from '../../shared/ui/avatar';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { formatLongDate, intervalLabel, SubscriptionsApi } from './subscriptions.api';

const PRICE = /^\d[\d\s]*$/;
const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

/** Gyakori gyakoriságok gyorsgombnak. */
const PRESETS = [1, 2, 3, 6, 12];

function parsePrice(value: string): number | null {
  return PRICE.test(value.trim()) ? Number(value.replace(/\s/g, '')) : null;
}

const atLeastOneMember = (c: AbstractControl<string[]>): ValidationErrors | null =>
  c.value.length > 0 ? null : { noMember: true };

const positivePrice = (c: AbstractControl<string>): ValidationErrors | null => {
  const v = parsePrice(c.value);
  return v === null ? { pattern: true } : v > 0 ? null : { server: 'Az összeg legyen nagyobb nullánál.' };
};

const intervalRange = (c: AbstractControl<string>): ValidationErrors | null => {
  const n = Number(c.value);
  return Number.isInteger(n) && n >= 1 && n <= 60 ? null : { server: '1 és 60 közötti egész szám.' };
};

/** Az előfizetés vége nem lehet a kezdés előtt. */
const endAfterStart = (g: AbstractControl): ValidationErrors | null => {
  const start = g.get('startDate')?.value as string;
  const end = g.get('endDate')?.value as string;
  return start && end && end < start ? { endBeforeStart: true } : null;
};

/** Előfizetés felvétele és szerkesztése: összeg, hány havonta, mikortól, meddig, kik között. */
@Component({
  selector: 'app-subscription-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Avatar, FieldError, Icon],
  template: `
    <div class="mb-4 flex items-center gap-2">
      <a routerLink="/kiadasok/elofizetesek" class="btn btn-ghost btn-square" aria-label="Vissza">
        <app-icon name="arrow-left" />
      </a>
      <h1 class="flex-1 truncate text-xl font-bold">{{ id() ? 'Előfizetés szerkesztése' : 'Új előfizetés' }}</h1>
      @if (id() && !loading()) {
        <button type="button" class="btn btn-ghost btn-square text-error" aria-label="Törlés" (click)="askDelete()">
          <app-icon name="trash" />
        </button>
      }
    </div>

    @if (loading()) {
      <div class="flex justify-center py-16"><span class="loading loading-spinner loading-lg"></span></div>
    } @else if (!householdId()) {
      <div class="alert">
        <span>Előbb válassz vagy hozz létre háztartást.</span>
        <a routerLink="/haztartasok" class="btn btn-sm btn-primary">Háztartások</a>
      </div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" novalidate class="flex flex-col gap-4">
        <div class="card bg-base-100 shadow-sm">
          <div class="card-body gap-2 p-4">
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="name">Megnevezés</label>
              <input id="name" class="input w-full" formControlName="name" placeholder="pl. Netflix" autocomplete="off" />
              <app-field-error [control]="form.controls.name" />
            </fieldset>

            <fieldset class="fieldset">
              <label class="fieldset-legend" for="amount">Összeg alkalmanként</label>
              <label class="input w-full">
                <input
                  id="amount"
                  class="grow text-right tabular-nums"
                  formControlName="amount"
                  inputmode="numeric"
                  pattern="[0-9 ]*"
                  placeholder="0"
                  autocomplete="off"
                />
                <span class="opacity-60">Ft</span>
              </label>
              <app-field-error [control]="form.controls.amount" />
            </fieldset>

            <fieldset class="fieldset">
              <label class="fieldset-legend" for="interval">Hány havonta kell fizetni?</label>
              <div class="flex flex-wrap items-center gap-2">
                <label class="input w-28">
                  <input id="interval" class="grow text-right tabular-nums" formControlName="interval" inputmode="numeric" autocomplete="off" />
                  <span class="opacity-60">hó</span>
                </label>
                @for (p of presets; track p) {
                  <button
                    type="button"
                    class="btn btn-sm min-h-11"
                    [class.btn-primary]="values().interval === '' + p"
                    (click)="setInterval(p)"
                  >
                    {{ label(p) }}
                  </button>
                }
              </div>
              <app-field-error [control]="form.controls.interval" />
            </fieldset>

            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <fieldset class="fieldset">
                <label class="fieldset-legend" for="start">Mikortól (első fizetés)</label>
                <input id="start" type="date" class="input w-full" formControlName="startDate" />
                <app-field-error [control]="form.controls.startDate" />
              </fieldset>
              <fieldset class="fieldset">
                <label class="fieldset-legend" for="end">Meddig (nem kötelező)</label>
                <input id="end" type="date" class="input w-full" formControlName="endDate" />
                <app-field-error [control]="form.controls.endDate" />
                @if (form.errors?.['endBeforeStart'] && form.controls.endDate.touched) {
                  <p class="mt-1 text-sm text-error" role="alert">A vége nem lehet a kezdés előtt.</p>
                } @else if (!values().endDate) {
                  <p class="label">Üresen hagyva határozatlan ideig.</p>
                }
              </fieldset>
            </div>

            <fieldset class="fieldset">
              <label class="fieldset-legend" for="note">Megjegyzés</label>
              <textarea id="note" class="textarea w-full" rows="2" formControlName="note"></textarea>
              <app-field-error [control]="form.controls.note" />
            </fieldset>
          </div>
        </div>

        <div class="card bg-base-100 shadow-sm">
          <div class="card-body gap-2 p-4">
            <h2 class="font-semibold">Kik fizetik?</h2>
            <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Kik fizetik">
              @for (m of chips(); track m.userId) {
                <button
                  type="button"
                  class="flex h-11 w-11 items-center justify-center rounded-full transition"
                  [class.opacity-30]="!values().sharedBy.includes(m.userId)"
                  [class.grayscale]="!values().sharedBy.includes(m.userId)"
                  [attr.aria-pressed]="values().sharedBy.includes(m.userId)"
                  [attr.aria-label]="m.name + (m.active ? '' : ' (korábbi tag)')"
                  [title]="m.name"
                  (click)="toggleMember(m.userId)"
                >
                  <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="32" />
                </button>
              }
              @if (activeMembers().length > 1) {
                <button type="button" class="btn btn-ghost btn-sm min-h-11" (click)="selectAll()">Mindenkié</button>
              }
            </div>
            @if (form.controls.sharedBy.touched && form.controls.sharedBy.invalid) {
              <p class="text-sm text-error" role="alert">
                {{ form.controls.sharedBy.errors?.['server'] ?? 'Jelölj meg legalább egy tagot.' }}
              </p>
            }
            @if (splitText(); as s) {
              <p class="text-sm opacity-70">{{ s }}</p>
            }
          </div>
        </div>

        <div role="note" class="alert alert-soft">
          <app-icon name="repeat" [size]="20" />
          <span>{{ summary() }}</span>
        </div>

        <div
          class="sticky bottom-[var(--dock-h)] z-10 -mx-4 -mb-12 flex items-center justify-end gap-3 border-t border-base-300 bg-base-100/95 px-4 py-3 backdrop-blur lg:bottom-4 lg:mx-0 lg:rounded-box lg:border"
        >
          <button type="submit" class="btn btn-primary btn-lg" [disabled]="saving()">
            @if (saving()) {<span class="loading loading-spinner"></span>}
            Mentés
          </button>
        </div>
      </form>
    }

    <dialog #confirmDialog class="modal modal-bottom sm:modal-middle">
      <div class="modal-box">
        <h3 class="text-lg font-bold">Törlöd az előfizetést?</h3>
        <p class="py-3">Több kiadást nem rögzít. A már rögzített kiadások megmaradnak, azokat a Kiadásoknál törölheted.</p>
        <div class="modal-action">
          <form method="dialog"><button class="btn btn-ghost">Mégse</button></form>
          <button type="button" class="btn btn-error" [disabled]="saving()" (click)="confirmDelete()">
            @if (saving()) {<span class="loading loading-spinner"></span>}
            Törlés
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop"><button>Bezárás</button></form>
    </dialog>
  `,
})
export class SubscriptionFormPage implements OnInit {
  private readonly ctx = inject(HouseholdContext);
  private readonly auth = inject(AuthService);
  private readonly api = inject(SubscriptionsApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** `/kiadasok/elofizetesek/:id` szerkesztésnél; újnál üres. */
  readonly id = input<string>();

  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly presets = PRESETS;
  protected readonly label = intervalLabel;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly householdId = signal<string | null>(null);

  protected readonly form = this.fb.group(
    {
      name: ['', [Validators.required, Validators.maxLength(120)]],
      amount: ['', [Validators.required, positivePrice]],
      interval: ['1', [Validators.required, intervalRange]],
      startDate: [todayInBudapest(), Validators.required],
      endDate: [''],
      note: ['', Validators.maxLength(500)],
      sharedBy: this.fb.control<string[]>([], atLeastOneMember),
    },
    { validators: endAfterStart },
  );

  protected readonly values = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  private readonly members = computed<HouseholdMemberDto[]>(
    () => this.ctx.households().find((h) => h.id === this.householdId())?.members ?? [],
  );
  protected readonly activeMembers = computed(() => this.members().filter((m) => m.active));

  /** Az aktív tagok, és a korábbiak közül csak a már kijelöltek. */
  protected readonly chips = computed<HouseholdMemberDto[]>(() => {
    const selected = this.values().sharedBy;
    return this.members().filter((m) => m.active || selected.includes(m.userId));
  });

  protected readonly splitText = computed(() => {
    const v = this.values();
    const price = parsePrice(v.amount);
    if (v.sharedBy.length < 2 || price === null) return null;
    const parts = splitEvenly(price, v.sharedBy.length);
    const max = parts[0]!;
    const min = parts[parts.length - 1]!;
    return `${v.sharedBy.length} fő, fejenként ${max === min ? fmt.format(max) : `${fmt.format(max)} / ${fmt.format(min)}`} Ft`;
  });

  /** Egy mondat arról, mi fog történni mentéskor. */
  protected readonly summary = computed(() => {
    const v = this.values();
    const n = Number(v.interval);
    const every = Number.isInteger(n) && n >= 1 ? intervalLabel(n) : '…';
    const start = v.startDate ? formatLongDate(v.startDate) : '…';
    const end = v.endDate ? `, legkésőbb ${formatLongDate(v.endDate)}` : ', határozatlan ideig';
    const past =
      v.startDate && v.startDate <= todayInBudapest() && !this.id()
        ? ' A mai napig esedékes alkalmak mentéskor azonnal bekerülnek.'
        : '';
    return `Első fizetés: ${start}, utána ${every}${end}. Minden alkalommal magától bekerül a kiadások közé.${past}`;
  });

  private get me(): string {
    return this.auth.user()?.id ?? '';
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.ctx.ensureLoaded();
      const active = this.ctx.active();
      this.householdId.set(active?.id ?? null);
      const id = this.id();
      if (!id) {
        const all = this.activeMembers().map((m) => m.userId);
        this.form.controls.sharedBy.setValue(all.length ? all : this.me ? [this.me] : []);
        return;
      }
      if (!active) return;
      const s = await this.api.get(active.id, id);
      this.form.setValue({
        name: s.name,
        amount: String(s.amountHuf),
        interval: String(s.intervalMonths),
        startDate: s.startDate,
        endDate: s.endDate ?? '',
        note: s.note,
        sharedBy: s.sharedBy,
      });
    } catch (e) {
      this.toast.error(errorMessage(e));
      void this.router.navigate(['/kiadasok/elofizetesek']);
    } finally {
      this.loading.set(false);
    }
  }

  protected setInterval(months: number): void {
    this.form.controls.interval.setValue(String(months));
    this.form.controls.interval.markAsTouched();
  }

  protected toggleMember(userId: string): void {
    const current = this.form.controls.sharedBy.value;
    this.setMembers(current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId]);
  }

  protected selectAll(): void {
    const former = this.form.controls.sharedBy.value.filter((id) => !this.activeMembers().some((m) => m.userId === id));
    this.setMembers([...this.activeMembers().map((m) => m.userId), ...former]);
  }

  /** A háztartás tagsorrendje szerint (splitEvenly a sorrendre épít). */
  private setMembers(ids: string[]): void {
    const order = this.members().map((m) => m.userId);
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    this.form.controls.sharedBy.setValue([...ids].sort((a, b) => rank(a) - rank(b)));
    this.form.controls.sharedBy.markAsTouched();
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    const householdId = this.householdId();
    if (this.form.invalid || this.saving() || !householdId) {
      if (this.form.invalid) this.toast.error('Javítsd a jelölt mezőket.');
      return;
    }
    const v = this.form.getRawValue();
    const body: SubscriptionRequest = {
      name: v.name.trim(),
      amountHuf: parsePrice(v.amount) ?? 0,
      intervalMonths: Number(v.interval),
      startDate: v.startDate,
      endDate: v.endDate || null,
      sharedBy: v.sharedBy,
      note: v.note.trim(),
    };
    this.saving.set(true);
    try {
      const id = this.id();
      if (id) await this.api.update(householdId, id, body);
      else await this.api.create(householdId, body);
      this.toast.success(id ? 'Előfizetés mentve.' : 'Előfizetés felvéve.');
      void this.router.navigate(['/kiadasok/elofizetesek']);
    } catch (e) {
      const mapped = applyServerErrors(this.form, this.mapServerPaths(e));
      if (!mapped) this.toast.error(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  /** amountHuf → amount, intervalMonths → interval, sharedBy.N → sharedBy. */
  private mapServerPaths(error: unknown): unknown {
    const err = error as { error?: { errors?: { path: string; message: string }[] } };
    for (const e of err?.error?.errors ?? []) {
      e.path = e.path.replace(/^amountHuf$/, 'amount').replace(/^intervalMonths$/, 'interval').replace(/^sharedBy\.\d+$/, 'sharedBy');
    }
    return error;
  }

  protected askDelete(): void {
    this.confirmDialog()?.nativeElement.showModal();
  }

  protected async confirmDelete(): Promise<void> {
    const id = this.id();
    const householdId = this.householdId();
    if (!id || !householdId || this.saving()) return;
    this.saving.set(true);
    try {
      await this.api.remove(householdId, id);
      this.confirmDialog()?.nativeElement.close();
      this.toast.success('Előfizetés törölve.');
      void this.router.navigate(['/kiadasok/elofizetesek']);
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }
}

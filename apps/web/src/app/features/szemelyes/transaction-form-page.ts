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
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators, type AbstractControl, type ValidationErrors } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  todayInBudapest,
  type PersonalTransactionRequest,
  type ReceiptScanResult,
  type TransactionType,
} from '@expensetracker/shared';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { ReceiptCapture } from '../../shared/receipt/receipt-capture';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { monthOrCurrent, PersonalApi } from './personal.api';

/** Story 4.1, 4.2: személyes kiadás / bevétel rögzítése, szerkesztése, törlése. */
@Component({
  selector: 'app-transaction-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Icon, FieldError, ReceiptCapture],
  template: `
    <div class="mb-4 flex items-center gap-2">
      <a class="btn btn-ghost btn-square" [routerLink]="'/szemelyes'" [queryParams]="{ honap: backMonth() }" aria-label="Vissza">
        <app-icon name="arrow-left" />
      </a>
      <h1 class="text-2xl font-bold">{{ heading() }}</h1>
    </div>

    @if (loading()) {
      <div class="flex justify-center py-12"><span class="loading loading-spinner loading-lg"></span></div>
    } @else {
      <form class="card bg-base-100 shadow-sm" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <div class="card-body gap-3 p-4">
          <div class="join w-full" role="radiogroup" aria-label="Típus">
            <input
              class="join-item btn btn-lg flex-1"
              [class.btn-error]="type() === 'expense'"
              type="radio"
              formControlName="type"
              value="expense"
              aria-label="Kiadás"
            />
            <input
              class="join-item btn btn-lg flex-1"
              [class.btn-success]="type() === 'income'"
              type="radio"
              formControlName="type"
              value="income"
              aria-label="Bevétel"
            />
          </div>

          @if (type() === 'expense') {
            <app-receipt-capture (scanned)="applyScan($event)" />
          }

          <fieldset class="fieldset">
            <label class="fieldset-legend" for="amount">Összeg</label>
            <label class="input input-lg w-full">
              <input
                #amountInput
                id="amount"
                class="grow tabular-nums"
                formControlName="amount"
                inputmode="numeric"
                autocomplete="off"
                placeholder="pl. 12 500"
              />
              <span class="opacity-60">Ft</span>
            </label>
            <app-field-error [control]="form.controls.amount" />
          </fieldset>

          <fieldset class="fieldset">
            <label class="fieldset-legend" for="title">Megnevezés</label>
            <input
              id="title"
              class="input w-full"
              formControlName="title"
              maxlength="120"
              [placeholder]="type() === 'income' ? 'pl. Eladtam a régi biciklit' : 'pl. Fodrász'"
            />
            <app-field-error [control]="form.controls.title" />
          </fieldset>

          <fieldset class="fieldset">
            <label class="fieldset-legend" for="date">Dátum</label>
            <input id="date" class="input w-full" type="date" formControlName="date" />
            <app-field-error [control]="form.controls.date" />
          </fieldset>

          <fieldset class="fieldset">
            <label class="fieldset-legend" for="note">Megjegyzés <span class="opacity-60">(nem kötelező)</span></label>
            <textarea id="note" class="textarea w-full" rows="2" formControlName="note" maxlength="500"></textarea>
            <app-field-error [control]="form.controls.note" />
          </fieldset>

          <div class="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            @if (id()) {
              <button type="button" class="btn btn-ghost text-error" (click)="confirmDialog()?.nativeElement?.showModal()">
                <app-icon name="trash" [size]="18" /> Törlés
              </button>
            } @else {
              <span></span>
            }
            <button type="submit" class="btn btn-primary btn-lg w-full sm:btn-md sm:w-auto" [disabled]="saving()">
              @if (saving()) {<span class="loading loading-spinner"></span>}
              Mentés
            </button>
          </div>
        </div>
      </form>
    }

    <dialog #confirm class="modal modal-bottom sm:modal-middle" aria-labelledby="confirm-title">
      <div class="modal-box">
        <h2 id="confirm-title" class="text-lg font-bold">Biztosan törlöd?</h2>
        <p class="py-3 text-sm opacity-80">„{{ form.controls.title.value }}” törlődik a listából és a kimutatásból.</p>
        <div class="modal-action flex-col-reverse gap-2 sm:flex-row">
          <form method="dialog" class="contents">
            <button class="btn btn-ghost w-full sm:w-auto">Mégse</button>
          </form>
          <button type="button" class="btn btn-error w-full sm:w-auto" [disabled]="saving()" (click)="remove()">Törlés</button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop"><button aria-label="Bezárás">bezárás</button></form>
    </dialog>
  `,
})
export class TransactionFormPage {
  private readonly api = inject(PersonalApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Route paraméter (szerkesztés). */
  readonly id = input<string>();
  /** Query paraméterek: `?tipus=kiadas|bevetel&honap=YYYY-MM`. */
  readonly tipus = input<string>();
  readonly honap = input<string>();

  protected readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirm');
  private readonly amountInput = viewChild<ElementRef<HTMLInputElement>>('amountInput');

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);

  protected readonly form = this.fb.group({
    type: this.fb.control<TransactionType>('expense'),
    amount: ['', [Validators.required, Validators.pattern(/^\s*\d[\d\s.]*$/), positiveHuf]],
    title: ['', [Validators.required, Validators.maxLength(120)]],
    date: [todayInBudapest(), Validators.required],
    note: ['', Validators.maxLength(500)],
  });

  protected readonly type = toSignal(this.form.controls.type.valueChanges, { initialValue: this.form.controls.type.value });
  private readonly date = toSignal(this.form.controls.date.valueChanges, { initialValue: this.form.controls.date.value });

  protected readonly heading = computed(() => {
    const noun = this.type() === 'income' ? 'bevétel' : 'kiadás';
    return this.id() ? `${noun[0]!.toUpperCase()}${noun.slice(1)} szerkesztése` : `Új ${noun}`;
  });
  /** Mentés után a tétel hónapjára térünk vissza. */
  protected readonly backMonth = computed(() => monthOrCurrent(this.honap() ?? this.date().slice(0, 7)));

  constructor() {
    effect(() => {
      const id = this.id();
      const tipus = this.tipus();
      untracked(() => (id ? this.load(id) : this.form.controls.type.setValue(tipus === 'bevetel' ? 'income' : 'expense')));
    });
    // Új tételnél rögtön az összeg mezőbe kerül a fókusz (gyors rögzítés).
    effect(() => {
      const el = this.amountInput()?.nativeElement;
      if (el && !this.id()) untracked(() => el.focus());
    });
  }

  private load(id: string): void {
    this.loading.set(true);
    this.api.get(id).subscribe({
      next: (t) => {
        this.form.setValue({ type: t.type, amount: formatHuf(t.amountHuf), title: t.title, date: t.date, note: t.note });
        this.loading.set(false);
      },
      error: (e: unknown) => {
        this.toast.error(errorMessage(e));
        void this.router.navigate(['/szemelyes'], { queryParams: { honap: this.backMonth() } });
      },
    });
  }

  /** Blokk beolvasás javaslata: összeg, megnevezés (bolt), dátum – a felhasználó még átírhatja. */
  protected applyScan(scan: ReceiptScanResult): void {
    const total = scan.totalHuf ?? scan.items.reduce((s, i) => s + i.totalHuf, 0);
    if (total > 0) this.form.controls.amount.setValue(formatHuf(total));
    if (scan.store) this.form.controls.title.setValue(scan.store);
    if (scan.date) this.form.controls.date.setValue(scan.date);
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const body: PersonalTransactionRequest = {
      type: v.type,
      amountHuf: parseHuf(v.amount),
      title: v.title.trim(),
      date: v.date,
      note: v.note.trim(),
    };
    const id = this.id();
    this.saving.set(true);
    (id ? this.api.update(id, body) : this.api.create(body)).subscribe({
      next: (t) => this.done(t.date.slice(0, 7), id ? 'Mentve.' : t.type === 'income' ? 'Bevétel rögzítve.' : 'Kiadás rögzítve.'),
      error: (e: unknown) => {
        if (!applyServerErrors(this.form, e)) this.toast.error(errorMessage(e));
        this.saving.set(false);
      },
    });
  }

  protected remove(): void {
    const id = this.id();
    if (!id || this.saving()) return;
    this.saving.set(true);
    this.api.remove(id).subscribe({
      next: () => {
        this.confirmDialog()?.nativeElement.close();
        this.done(this.form.controls.date.value.slice(0, 7), 'Törölve.');
      },
      error: (e: unknown) => {
        this.toast.error(errorMessage(e));
        this.saving.set(false);
      },
    });
  }

  private done(month: string, message: string): void {
    this.saving.set(false);
    this.toast.success(message);
    void this.router.navigate(['/szemelyes'], { queryParams: { honap: month } });
  }
}

/** Nullánál nagyobb összeg kell; az üzenetet a FieldError `server` kulcsként írja ki. */
function positiveHuf(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value.trim();
  return value !== '' && /^[\d\s.]+$/.test(value) && parseHuf(value) === 0
    ? { server: 'Az összeg legyen nagyobb nullánál.' }
    : null;
}

/** „12 500” / „12.500” → 12500 (egész forint, INV-3). */
function parseHuf(text: string): number {
  return Number(text.replace(/[\s.]/g, ''));
}

function formatHuf(value: number): string {
  return value.toLocaleString('hu-HU').replace(/\s/g, ' ');
}

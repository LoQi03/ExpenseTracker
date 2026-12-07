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
  FormArray,
  FormControl,
  FormGroup,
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
  type HouseholdExpenseDto,
  type HouseholdExpenseRequest,
  type HouseholdMemberDto,
  type ReceiptScanResult,
} from '@expensetracker/shared';
import { map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HouseholdContext } from '../../core/household/household-context';
import { errorMessage, problemOf } from '../../core/http/problem';
import { ReceiptCapture } from '../../shared/receipt/receipt-capture';
import { Avatar } from '../../shared/ui/avatar';
import { FieldError } from '../../shared/ui/field-error';
import { HufPipe } from '../../shared/ui/huf.pipe';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { ExpensesApi } from './expenses.api';

type ItemGroup = FormGroup<{
  name: FormControl<string>;
  quantity: FormControl<string>;
  price: FormControl<string>;
  purchasedBy: FormControl<string[]>;
}>;

interface ItemSeed {
  name?: string;
  quantity?: number;
  totalHuf?: number | null;
  purchasedBy?: string[];
}

const PRICE = /^\d[\d\s]*$/;
const QUANTITY = /^\d+([.,]\d+)?$/;

/** „1 234” → 1234; érvénytelennél null. */
function parsePrice(value: string): number | null {
  return PRICE.test(value.trim()) ? Number(value.replace(/\s/g, '')) : null;
}

function parseQuantity(value: string): number {
  return Number(value.trim().replace(',', '.'));
}

const atLeastOneMember = (c: AbstractControl<string[]>): ValidationErrors | null =>
  c.value.length > 0 ? null : { noMember: true };

const positiveQuantity = (c: AbstractControl<string>): ValidationErrors | null =>
  QUANTITY.test(c.value.trim()) && parseQuantity(c.value) > 0 ? null : { quantity: true };

const fmt = new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 });

/** Story 3.1, 3.2, 3.4: kiadás rögzítése és szerkesztése tételekkel, monogramos „ki vette” jelöléssel. */
@Component({
  selector: 'app-expense-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, Avatar, FieldError, HufPipe, Icon, ReceiptCapture],
  template: `
    <div class="mb-4 flex items-center gap-2">
      <a [routerLink]="'/kiadasok'" [queryParams]="backParams()" class="btn btn-ghost btn-square" aria-label="Vissza">
        <app-icon name="arrow-left" />
      </a>
      <h1 class="flex-1 truncate text-xl font-bold">{{ id() ? 'Kiadás szerkesztése' : 'Új kiadás' }}</h1>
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
        @if (!id()) {
          <app-receipt-capture (scanned)="applyScan($event)" />
        }
        @if (scanWarning(); as w) {
          <div role="alert" class="alert alert-warning">
            <app-icon name="warning" [size]="20" />
            <span>{{ w }}</span>
            <button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Bezárás" (click)="scanWarning.set(null)">
              <app-icon name="close" [size]="16" />
            </button>
          </div>
        }

        <div class="card bg-base-100 shadow-sm">
          <div class="card-body gap-2 p-4">
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <fieldset class="fieldset">
                <label class="fieldset-legend" for="date">Dátum</label>
                <input id="date" type="date" class="input w-full" formControlName="date" />
                <app-field-error [control]="form.controls.date" />
              </fieldset>
              <fieldset class="fieldset">
                <label class="fieldset-legend" for="store">Bolt</label>
                <input id="store" class="input w-full" formControlName="store" placeholder="pl. Spar" autocomplete="off" />
                <app-field-error [control]="form.controls.store" />
              </fieldset>
            </div>
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="note">Megjegyzés</label>
              <textarea id="note" class="textarea w-full" rows="2" formControlName="note"></textarea>
              <app-field-error [control]="form.controls.note" />
            </fieldset>
          </div>
        </div>

        <h2 class="px-1 text-lg font-semibold">Tételek</h2>
        <ul class="flex flex-col gap-3" formArrayName="items">
          @for (row of form.controls.items.controls; track row; let i = $index) {
            <li class="card bg-base-100 shadow-sm" [formGroupName]="i">
              <div class="card-body gap-2 p-3">
                <div class="flex items-start gap-2">
                  <fieldset class="fieldset flex-1 py-0">
                    <label class="sr-only" [for]="'name' + i">Tétel neve</label>
                    <input [id]="'name' + i" class="input w-full" formControlName="name" placeholder="Tétel neve" autocomplete="off" />
                    <app-field-error [control]="row.controls.name" />
                  </fieldset>
                  <button
                    type="button"
                    class="btn btn-ghost btn-square"
                    aria-label="Tétel törlése"
                    [disabled]="form.controls.items.length === 1"
                    (click)="removeItem(i)"
                  >
                    <app-icon name="close" />
                  </button>
                </div>
                <div class="flex gap-2">
                  <fieldset class="fieldset w-24 py-0">
                    <label class="fieldset-legend pt-0 text-xs" [for]="'qty' + i">Mennyiség</label>
                    <input [id]="'qty' + i" class="input w-full" formControlName="quantity" inputmode="decimal" autocomplete="off" />
                    @if (row.controls.quantity.touched && row.controls.quantity.invalid) {
                      <p class="mt-1 text-sm text-error" role="alert">Pozitív szám.</p>
                    }
                  </fieldset>
                  <fieldset class="fieldset flex-1 py-0">
                    <label class="fieldset-legend pt-0 text-xs" [for]="'price' + i">Ár összesen</label>
                    <label class="input w-full">
                      <input
                        [id]="'price' + i"
                        class="grow text-right tabular-nums"
                        formControlName="price"
                        inputmode="numeric"
                        pattern="[0-9 ]*"
                        placeholder="0"
                        autocomplete="off"
                      />
                      <span class="opacity-60">Ft</span>
                    </label>
                    <app-field-error [control]="row.controls.price" />
                  </fieldset>
                </div>

                <div class="flex flex-wrap items-center gap-1" role="group" aria-label="Ki vette">
                  @for (m of chipsFor(row.controls.purchasedBy.value); track m.userId) {
                    <button
                      type="button"
                      class="flex h-11 w-11 items-center justify-center rounded-full transition"
                      [class.opacity-30]="!row.controls.purchasedBy.value.includes(m.userId)"
                      [class.grayscale]="!row.controls.purchasedBy.value.includes(m.userId)"
                      [attr.aria-pressed]="row.controls.purchasedBy.value.includes(m.userId)"
                      [attr.aria-label]="m.name + (m.active ? '' : ' (korábbi tag)')"
                      [title]="m.name"
                      (click)="toggleMember(row, m.userId)"
                    >
                      <app-avatar [initials]="m.initials" [colorKey]="m.userId" [size]="32" />
                    </button>
                  }
                  @if (activeMembers().length > 1) {
                    <button type="button" class="btn btn-ghost btn-sm min-h-11" (click)="selectAll(row)">Mindenkié</button>
                  }
                </div>
                @if (row.controls.purchasedBy.touched && row.controls.purchasedBy.invalid) {
                  <p class="text-sm text-error" role="alert">
                    {{ row.controls.purchasedBy.errors?.['server'] ?? 'Jelölj meg legalább egy tagot.' }}
                  </p>
                }
                @if (splitText(values().items[i]); as s) {
                  <p class="text-sm opacity-70">{{ s }}</p>
                }
              </div>
            </li>
          }
        </ul>

        <button type="button" class="btn btn-outline btn-lg w-full" (click)="addItem()">
          <app-icon name="plus" /> Tétel
        </button>

        <!-- Mentés a hüvelykujj zónában, a dock fölött ragad. -->
        <div
          class="sticky bottom-[var(--dock-h)] z-10 -mx-4 mt-4 mb-[calc(var(--dock-h)-7rem)] lg:mb-0 flex items-center gap-3 border-t border-base-300 bg-base-100/95 px-4 py-3 backdrop-blur lg:bottom-4 lg:mx-0 lg:rounded-box lg:border"
        >
          <div class="flex-1">
            <div class="text-xs opacity-70">Összesen</div>
            <div class="text-xl font-bold tabular-nums">{{ total() | huf }}</div>
          </div>
          <button type="submit" class="btn btn-primary btn-lg" [disabled]="saving()">
            @if (saving()) {<span class="loading loading-spinner"></span>}
            Mentés
          </button>
        </div>
      </form>
    }

    <dialog #confirmDialog class="modal modal-bottom sm:modal-middle">
      <div class="modal-box">
        <h3 class="text-lg font-bold">Törlöd a kiadást?</h3>
        <p class="py-3">A kiadás eltűnik a listából és a kimutatásból.</p>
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
export class ExpenseFormPage implements OnInit {
  private readonly ctx = inject(HouseholdContext);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ExpensesApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** `/kiadasok/:id` szerkesztésnél (route input binding); újnál üres. */
  readonly id = input<string>();

  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly scanWarning = signal<string | null>(null);
  protected readonly householdId = signal<string | null>(null);

  protected readonly form = this.fb.group({
    date: [todayInBudapest(), Validators.required],
    store: ['', Validators.maxLength(80)],
    note: ['', Validators.maxLength(500)],
    items: this.fb.array<ItemGroup>([]),
  });

  protected readonly values = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  protected readonly total = computed(() =>
    this.values().items.reduce((sum, item) => sum + (parsePrice(item.price) ?? 0), 0),
  );

  private readonly members = computed<HouseholdMemberDto[]>(
    () => this.ctx.households().find((h) => h.id === this.householdId())?.members ?? [],
  );
  protected readonly activeMembers = computed(() => this.members().filter((m) => m.active));

  protected readonly backParams = computed(() => {
    const date = this.values().date;
    return /^\d{4}-\d{2}/.test(date) ? { honap: date.slice(0, 7) } : {};
  });

  private get me(): string {
    return this.auth.user()?.id ?? '';
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.ctx.ensureLoaded();
      const id = this.id();
      if (!id) {
        this.householdId.set(this.ctx.active()?.id ?? null);
        this.addItem();
        return;
      }
      const active = this.ctx.active();
      if (!active) return;
      // A link (pl. megosztott vagy régi) másik háztartásom kiadására is mutathat: előbb az aktívban,
      // aztán a többiben keressük, és megtalálva arra váltunk.
      const order = [active, ...this.ctx.households().filter((h) => h.id !== active.id)];
      let expense: HouseholdExpenseDto | null = null;
      let firstError: unknown = null;
      for (const h of order) {
        try {
          expense = await this.api.get(h.id, id);
          break;
        } catch (e) {
          firstError ??= e;
        }
      }
      if (!expense) throw firstError;
      if (expense.householdId !== active.id) this.ctx.select(expense.householdId);
      this.householdId.set(expense.householdId);
      this.fill(expense);
    } catch (e) {
      this.toast.error(errorMessage(e));
      void this.router.navigate(['/kiadasok']);
    } finally {
      this.loading.set(false);
    }
  }

  /** Tag-ikonok egy sorhoz: az aktív tagok, és a korábbiak közül csak a már kijelöltek. */
  protected chipsFor(selected: string[]): HouseholdMemberDto[] {
    const known = this.members().filter((m) => m.active || selected.includes(m.userId));
    const unknown = selected
      .filter((id) => !known.some((m) => m.userId === id))
      .map((id): HouseholdMemberDto => ({ userId: id, name: 'Ismeretlen tag', initials: '?', role: 'member', active: false }));
    return [...known, ...unknown];
  }

  protected toggleMember(row: ItemGroup, userId: string): void {
    const current = row.controls.purchasedBy.value;
    const next = current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId];
    this.setMembers(row, next);
  }

  protected selectAll(row: ItemGroup): void {
    const former = row.controls.purchasedBy.value.filter((id) => !this.activeMembers().some((m) => m.userId === id));
    this.setMembers(row, [...this.activeMembers().map((m) => m.userId), ...former]);
  }

  /** A sorrend a háztartás tagsorrendje, így a maradék forint kiosztása kiszámítható (splitEvenly). */
  private setMembers(row: ItemGroup, ids: string[]): void {
    const order = this.members().map((m) => m.userId);
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    row.controls.purchasedBy.setValue([...ids].sort((a, b) => rank(a) - rank(b)));
    row.controls.purchasedBy.markAsTouched();
  }

  /** Közös tételnél: „fejenként 334 / 333 Ft”. */
  protected splitText(item: { price: string; purchasedBy: string[] } | undefined): string | null {
    if (!item || item.purchasedBy.length < 2) return null;
    const price = parsePrice(item.price);
    if (price === null) return null;
    const parts = splitEvenly(price, item.purchasedBy.length);
    const max = parts[0]!;
    const min = parts[parts.length - 1]!;
    return `${item.purchasedBy.length} fő, fejenként ${max === min ? fmt.format(max) : `${fmt.format(max)} / ${fmt.format(min)}`} Ft`;
  }

  /** Új (kézi vagy beolvasott) tételnél alapból a háztartás összes aktív tagja vette (Máté kérése, 2026-12-06). */
  private defaultBuyers(): string[] {
    const all = this.activeMembers().map((m) => m.userId);
    return all.length ? all : this.me ? [this.me] : [];
  }

  protected addItem(seed: ItemSeed = {}): void {
    this.form.controls.items.push(this.itemGroup(seed));
  }

  protected removeItem(index: number): void {
    if (this.form.controls.items.length > 1) this.form.controls.items.removeAt(index);
  }

  /** Story 5.x: a blokk javaslata az űrlapba kerül; menteni a felhasználó ment (INV-5). */
  protected applyScan(result: ReceiptScanResult): void {
    if (result.store) this.form.controls.store.setValue(result.store);
    if (result.date) this.form.controls.date.setValue(result.date);
    const items = this.form.controls.items;
    // Az üres sorok helyére jönnek a beolvasott tételek.
    for (let i = items.length - 1; i >= 0; i--) {
      const v = items.at(i).getRawValue();
      if (!v.name.trim() && !v.price.trim()) items.removeAt(i);
    }
    for (const item of result.items) {
      items.push(this.itemGroup({ name: item.name, quantity: item.quantity, totalHuf: item.totalHuf }));
    }
    if (items.length === 0) this.addItem();
    const sum = result.items.reduce((s, item) => s + item.totalHuf, 0);
    this.scanWarning.set(
      result.totalHuf !== null && sum !== result.totalHuf
        ? `A tételek összege (${fmt.format(sum)} Ft) eltér a blokk végösszegétől (${fmt.format(result.totalHuf)} Ft). Ellenőrizd a tételeket!`
        : null,
    );
    // A kedvezmények már le vannak vonva a tételárakból; jelezzük, mennyi volt.
    const discount = result.items.reduce((s, item) => s + (item.discountHuf ?? 0), 0);
    if (discount > 0) this.toast.show(`A blokk kedvezményei (${fmt.format(discount)} Ft) levonva a tételekből.`, 'info');
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    const householdId = this.householdId();
    if (this.form.invalid || this.saving() || !householdId) {
      if (this.form.invalid) this.toast.error('Javítsd a jelölt mezőket.');
      return;
    }
    const v = this.form.getRawValue();
    const body: HouseholdExpenseRequest = {
      date: v.date,
      store: v.store.trim(),
      note: v.note.trim(),
      items: v.items.map((item) => ({
        name: item.name.trim(),
        quantity: parseQuantity(item.quantity),
        totalHuf: parsePrice(item.price) ?? 0,
        purchasedBy: item.purchasedBy,
      })),
    };
    this.saving.set(true);
    try {
      const id = this.id();
      const saved = id ? await this.api.update(householdId, id, body) : await this.api.create(householdId, body);
      this.toast.success(id ? 'Kiadás mentve.' : 'Kiadás rögzítve.');
      void this.router.navigate(['/kiadasok'], { queryParams: { honap: saved.date.slice(0, 7) } });
    } catch (e) {
      if (!this.applyServerErrors(e)) this.toast.error(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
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
      this.toast.success('Kiadás törölve.');
      void this.router.navigate(['/kiadasok'], { queryParams: this.backParams() });
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  private fill(e: HouseholdExpenseDto): void {
    this.form.patchValue({ date: e.date, store: e.store, note: e.note });
    this.form.controls.items.clear();
    for (const item of e.items) this.addItem(item);
  }

  private itemGroup(seed: ItemSeed): ItemGroup {
    return this.fb.group({
      name: [seed.name ?? '', [Validators.required, Validators.maxLength(120)]],
      quantity: [String(seed.quantity ?? 1).replace('.', ','), positiveQuantity],
      price: [seed.totalHuf == null ? '' : String(seed.totalHuf), [Validators.required, Validators.pattern(PRICE)]],
      purchasedBy: this.fb.control<string[]>(seed.purchasedBy ?? this.defaultBuyers(), atLeastOneMember),
    });
  }

  /** A szerver errors[] útvonalait (pl. items.0.purchasedBy.1) a legközelebbi mezőre teszi. */
  private applyServerErrors(error: unknown): boolean {
    let applied = false;
    for (const e of problemOf(error)?.errors ?? []) {
      const path = e.path.replace(/^items\.(\d+)\.totalHuf/, 'items.$1.price').split('.');
      let control: AbstractControl | null = null;
      while (path.length && !(control = this.form.get(path.join('.')))) path.pop();
      if (control && control !== this.form) {
        control.setErrors({ server: e.message });
        control.markAsTouched();
        applied = true;
      }
    }
    return applied;
  }
}

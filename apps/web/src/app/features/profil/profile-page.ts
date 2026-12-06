import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { PwaService } from '../../core/pwa/pwa.service';
import { Avatar } from '../../shared/ui/avatar';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { ToastService } from '../../shared/ui/toast.service';
import { PasswordInput } from '../auth/password-input';

/** Story 1.5 és 1.6: név, havi jövedelem, jelszócsere, app telepítése, kijelentkezés. */
@Component({
  selector: 'app-profile-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, CurrencyPipe, Avatar, Icon, FieldError, PasswordInput],
  template: `
    @if (auth.user(); as user) {
      <section class="mb-6 flex items-center gap-4">
        <app-avatar [initials]="user.initials" [colorKey]="user.id" [size]="64" />
        <div class="min-w-0">
          <h1 class="truncate text-2xl font-bold">{{ user.name }}</h1>
          <p class="truncate text-sm opacity-70">{{ user.email }}</p>
        </div>
      </section>

      <div class="flex flex-col gap-4">
        <form class="card bg-base-100 shadow-sm" [formGroup]="profile" (ngSubmit)="saveProfile()" novalidate>
          <div class="card-body gap-3 p-4">
            <h2 class="card-title text-lg">Adataim</h2>
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="name">Név</label>
              <input id="name" class="input w-full" formControlName="name" autocomplete="name" />
              <app-field-error [control]="profile.controls.name" />
            </fieldset>
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="income">Havi jövedelem</label>
              <label class="input w-full">
                <input
                  id="income"
                  class="grow"
                  formControlName="monthlyIncomeHuf"
                  inputmode="numeric"
                  pattern="[0-9 ]*"
                  placeholder="pl. 450 000"
                />
                <span class="opacity-60">Ft</span>
              </label>
              <p class="label">Csak te látod. A havi kimutatás ehhez méri a kiadásaidat.</p>
              <app-field-error [control]="profile.controls.monthlyIncomeHuf" />
            </fieldset>
            @if (user.monthlyIncomeHuf !== null) {
              <p class="text-sm opacity-70">Mentett jövedelem: {{ user.monthlyIncomeHuf | currency: 'HUF' : 'symbol' : '1.0-0' }}</p>
            }
            <button type="submit" class="btn btn-primary w-full sm:w-auto sm:self-end" [disabled]="savingProfile()">
              @if (savingProfile()) {<span class="loading loading-spinner"></span>}
              Mentés
            </button>
          </div>
        </form>

        <form class="card bg-base-100 shadow-sm" [formGroup]="password" (ngSubmit)="changePassword()" novalidate>
          <div class="card-body gap-3 p-4">
            <h2 class="card-title text-lg">Jelszó módosítása</h2>
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="current">Jelenlegi jelszó</label>
              <app-password-input [control]="password.controls.currentPassword" inputId="current" label="Jelenlegi jelszó" />
              <app-field-error [control]="password.controls.currentPassword" />
            </fieldset>
            <fieldset class="fieldset">
              <label class="fieldset-legend" for="new">Új jelszó</label>
              <app-password-input
                [control]="password.controls.newPassword"
                inputId="new"
                label="Új jelszó"
                autocomplete="new-password"
              />
              <p class="label">Legalább 8 karakter. A többi eszközön ki leszel jelentkeztetve.</p>
              <app-field-error [control]="password.controls.newPassword" />
            </fieldset>
            <button type="submit" class="btn btn-outline w-full sm:w-auto sm:self-end" [disabled]="savingPassword()">
              @if (savingPassword()) {<span class="loading loading-spinner"></span>}
              <app-icon name="key" [size]="18" /> Jelszó módosítása
            </button>
          </div>
        </form>

        @if (!pwa.isStandalone()) {
          <div class="card bg-base-100 shadow-sm">
            <div class="card-body gap-3 p-4">
              <h2 class="card-title text-lg">Telepítés a telefonra</h2>
              @if (pwa.canInstall()) {
                <p class="text-sm">Tedd ki az appot a kezdőképernyőre, és úgy nyílik meg, mint egy telepített alkalmazás.</p>
                <button type="button" class="btn btn-secondary w-full sm:w-auto" (click)="pwa.install()">
                  <app-icon name="install" [size]="18" /> Telepítés
                </button>
              } @else if (pwa.isIos) {
                <p class="text-sm">
                  iPhone-on a Safari <strong>Megosztás</strong> gombjával, majd a <strong>Főképernyőhöz adás</strong> menüponttal telepítheted.
                </p>
              } @else {
                <p class="text-sm">A böngésző menüjében az <strong>Alkalmazás telepítése</strong> vagy a <strong>Hozzáadás a kezdőképernyőhöz</strong> ponttal telepítheted.</p>
              }
            </div>
          </div>
        }

        <button type="button" class="btn btn-ghost w-full text-error" (click)="auth.logout()">
          <app-icon name="logout" [size]="18" /> Kijelentkezés
        </button>
      </div>
    }
  `,
})
export class ProfilePage {
  protected readonly auth = inject(AuthService);
  protected readonly pwa = inject(PwaService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);

  protected readonly profile = this.fb.group({
    name: [this.auth.user()?.name ?? '', [Validators.required, Validators.maxLength(80)]],
    monthlyIncomeHuf: [formatHuf(this.auth.user()?.monthlyIncomeHuf ?? null), Validators.pattern(/^[\d\s]*$/)],
  });

  protected readonly password = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });

  protected saveProfile(): void {
    this.profile.markAllAsTouched();
    if (this.profile.invalid || this.savingProfile()) return;
    const { name, monthlyIncomeHuf } = this.profile.getRawValue();
    const digits = monthlyIncomeHuf.replace(/\s/g, '');
    this.savingProfile.set(true);
    this.auth.updateProfile({ name, monthlyIncomeHuf: digits === '' ? null : Number(digits) }).subscribe({
      next: (user) => {
        this.profile.setValue({ name: user.name, monthlyIncomeHuf: formatHuf(user.monthlyIncomeHuf) });
        this.toast.success('Mentve.');
        this.savingProfile.set(false);
      },
      error: (e: unknown) => {
        if (!applyServerErrors(this.profile, e)) this.toast.error(errorMessage(e));
        this.savingProfile.set(false);
      },
    });
  }

  protected changePassword(): void {
    this.password.markAllAsTouched();
    if (this.password.invalid || this.savingPassword()) return;
    this.savingPassword.set(true);
    this.auth.changePassword(this.password.getRawValue()).subscribe({
      next: () => {
        this.password.reset();
        this.toast.success('A jelszó megváltozott.');
        this.savingPassword.set(false);
      },
      error: (e: unknown) => {
        if (!applyServerErrors(this.password, e)) this.toast.error(errorMessage(e));
        this.savingPassword.set(false);
      },
    });
  }
}

/** 450000 → „450 000” a mezőben. */
function formatHuf(value: number | null): string {
  return value === null ? '' : value.toLocaleString('hu-HU').replace(/ /g, ' ');
}

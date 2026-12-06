import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/guards';
import { errorMessage } from '../../core/http/problem';
import { FieldError } from '../../shared/ui/field-error';
import { AuthLayout } from './auth-layout';
import { PasswordInput } from './password-input';

/** Story 1.4: belépés e-mail címmel és jelszóval. */
@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, AuthLayout, PasswordInput, FieldError],
  template: `
    <app-auth-layout heading="Belépés">
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-3" novalidate>
        @if (error(); as e) {
          <div role="alert" class="alert alert-error alert-soft text-sm">{{ e }}</div>
        }
        <fieldset class="fieldset">
          <label class="fieldset-legend" for="email">E-mail</label>
          <input
            id="email"
            type="email"
            class="input w-full"
            formControlName="email"
            autocomplete="email"
            inputmode="email"
            autocapitalize="none"
          />
          <app-field-error [control]="form.controls.email" />
        </fieldset>
        <fieldset class="fieldset">
          <label class="fieldset-legend" for="password">Jelszó</label>
          <app-password-input [control]="form.controls.password" inputId="password" />
          <app-field-error [control]="form.controls.password" />
        </fieldset>
        <button type="submit" class="btn btn-primary btn-lg mt-2 w-full" [disabled]="busy()">
          @if (busy()) {<span class="loading loading-spinner"></span>}
          Belépés
        </button>
      </form>
      <p class="text-center text-sm">
        Még nincs fiókod?
        <a routerLink="/regisztracio" [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : {}" class="link link-primary font-medium">Regisztráció</a>
      </p>
    </app-auth-layout>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** A belépés után ide térünk vissza (pl. meghívó link, 2. epic). */
  readonly returnUrl = input<string>();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl()), { replaceUrl: true }),
      error: (e: unknown) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}

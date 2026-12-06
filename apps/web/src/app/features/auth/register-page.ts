import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/auth/guards';
import { applyServerErrors, errorMessage } from '../../core/http/problem';
import { FieldError } from '../../shared/ui/field-error';
import { AuthLayout } from './auth-layout';
import { PasswordInput } from './password-input';

/** Story 1.3: regisztráció névvel, e-mail címmel, jelszóval; utána azonnal be van jelentkezve. */
@Component({
  selector: 'app-register-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, AuthLayout, PasswordInput, FieldError],
  template: `
    <app-auth-layout heading="Regisztráció">
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-3" novalidate>
        @if (error(); as e) {
          <div role="alert" class="alert alert-error alert-soft text-sm">{{ e }}</div>
        }
        <fieldset class="fieldset">
          <label class="fieldset-legend" for="name">Név</label>
          <input id="name" type="text" class="input w-full" formControlName="name" autocomplete="name" autocapitalize="words" />
          <p class="label">A monogramod ebből lesz (pl. Nagy Máté → NM).</p>
          <app-field-error [control]="form.controls.name" />
        </fieldset>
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
          <app-password-input [control]="form.controls.password" inputId="password" autocomplete="new-password" />
          <p class="label">Legalább 8 karakter.</p>
          <app-field-error [control]="form.controls.password" />
        </fieldset>
        <button type="submit" class="btn btn-primary btn-lg mt-2 w-full" [disabled]="busy()">
          @if (busy()) {<span class="loading loading-spinner"></span>}
          Fiók létrehozása
        </button>
      </form>
      <p class="text-center text-sm">
        Van már fiókod?
        <a routerLink="/belepes" [queryParams]="returnUrl() ? { returnUrl: returnUrl() } : {}" class="link link-primary font-medium">Belépés</a>
      </p>
    </app-auth-layout>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly returnUrl = input<string>();
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
  });

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl()), { replaceUrl: true }),
      error: (e: unknown) => {
        if (!applyServerErrors(this.form, e)) this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}

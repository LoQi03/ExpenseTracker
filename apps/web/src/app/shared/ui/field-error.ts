import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { AbstractControl } from '@angular/forms';

/** Mezőszintű hibaüzenet magyarul; csak érintett (touched) mezőnél jelenik meg. */
export function fieldErrorText(control: AbstractControl | null): string | null {
  if (!control || !control.errors || !control.touched) return null;
  const e = control.errors;
  if (e['server']) return e['server'] as string;
  if (e['required']) return 'Kötelező mező.';
  if (e['email']) return 'Érvénytelen e-mail cím.';
  if (e['minlength']) return `Legalább ${(e['minlength'] as { requiredLength: number }).requiredLength} karakter.`;
  if (e['maxlength']) return `Legfeljebb ${(e['maxlength'] as { requiredLength: number }).requiredLength} karakter.`;
  if (e['min']) return 'Nem lehet negatív.';
  if (e['pattern']) return 'Egész forint összeget adj meg.';
  if (e['mismatch']) return 'A két jelszó nem egyezik.';
  return 'Hibás érték.';
}

@Component({
  selector: 'app-field-error',
  changeDetection: ChangeDetectionStrategy.Default,
  template: `@if (text(); as t) {<p class="mt-1 text-sm text-error" role="alert">{{ t }}</p>}`,
})
export class FieldError {
  readonly control = input.required<AbstractControl | null>();
  protected text = () => fieldErrorText(this.control());
}

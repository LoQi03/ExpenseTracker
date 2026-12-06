import { HttpErrorResponse } from '@angular/common/http';
import type { AbstractControl, FormGroup } from '@angular/forms';
import type { ProblemDetails } from '@expensetracker/shared';

export function problemOf(error: unknown): ProblemDetails | null {
  if (error instanceof HttpErrorResponse && error.error && typeof error.error === 'object' && 'title' in error.error) {
    return error.error as ProblemDetails;
  }
  return null;
}

/** Egy hibához megjeleníthető magyar üzenet. */
export function errorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 0) return 'Nincs kapcsolat a szerverrel.';
  const problem = problemOf(error);
  return problem?.detail ?? problem?.title ?? 'Váratlan hiba történt.';
}

/** A szerver mezőnkénti hibáit (AD-9 errors[]) a megfelelő űrlapmezőkre teszi. */
export function applyServerErrors(form: FormGroup, error: unknown): boolean {
  const errors = problemOf(error)?.errors ?? [];
  let applied = false;
  for (const e of errors) {
    const control: AbstractControl | null = form.get(e.path);
    if (control) {
      control.setErrors({ server: e.message });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}

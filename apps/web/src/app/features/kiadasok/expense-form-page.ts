import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Váz: a megfelelő epic tölti ki. */
@Component({
  selector: 'app-expense-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<p>Hamarosan.</p>',
})
export class ExpenseFormPage {}

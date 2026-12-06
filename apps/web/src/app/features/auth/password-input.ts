import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { ReactiveFormsModule, type FormControl } from '@angular/forms';
import { Icon } from '../../shared/ui/icon';

/** Jelszó mező megjelenítés gombbal (telefonon gyakori elgépelés ellen). */
@Component({
  selector: 'app-password-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, Icon],
  template: `
    <label class="input w-full">
      <input
        [type]="visible() ? 'text' : 'password'"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete()"
        [attr.id]="inputId()"
        [attr.aria-label]="label()"
        class="grow"
      />
      <button
        type="button"
        class="btn btn-ghost btn-xs btn-square"
        [attr.aria-label]="visible() ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'"
        (click)="visible.set(!visible())"
      >
        <app-icon [name]="visible() ? 'eye-off' : 'eye'" [size]="18" />
      </button>
    </label>
  `,
})
export class PasswordInput {
  readonly control = input.required<FormControl<string>>();
  readonly autocomplete = input('current-password');
  readonly inputId = input<string>();
  readonly label = input('Jelszó');
  protected readonly visible = signal(false);
}

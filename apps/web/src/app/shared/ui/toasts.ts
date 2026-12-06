import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

/** A toast értesítések megjelenítése; telefonon az alsó menü fölött. */
@Component({
  selector: 'app-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toast toast-center z-50 mb-20 w-[calc(100%-2rem)] max-w-md lg:toast-end lg:mb-4" aria-live="polite">
      @for (t of toasts.toasts(); track t.id) {
        <div
          role="status"
          class="alert shadow-lg"
          [class.alert-success]="t.kind === 'success'"
          [class.alert-error]="t.kind === 'error'"
          [class.alert-info]="t.kind === 'info'"
        >
          <span class="flex-1">{{ t.text }}</span>
          @if (t.action; as action) {
            <button type="button" class="btn btn-sm" (click)="action.run(); toasts.dismiss(t.id)">{{ action.label }}</button>
          } @else {
            <button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Bezárás" (click)="toasts.dismiss(t.id)">✕</button>
          }
        </div>
      }
    </div>
  `,
})
export class Toasts {
  protected readonly toasts = inject(ToastService);
}

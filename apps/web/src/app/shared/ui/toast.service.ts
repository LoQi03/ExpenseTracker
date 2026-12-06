import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
  action?: { label: string; run: () => void };
}

/** daisyUI `toast` értesítések; a keret (Shell) jeleníti meg. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly toasts = signal<Toast[]>([]);

  show(text: string, kind: Toast['kind'] = 'info', options: { action?: Toast['action']; sticky?: boolean } = {}): void {
    const toast: Toast = { id: this.nextId++, kind, text, action: options.action };
    this.toasts.update((list) => [...list, toast]);
    if (!options.sticky) setTimeout(() => this.dismiss(toast.id), kind === 'error' ? 6000 : 3500);
  }

  success(text: string): void {
    this.show(text, 'success');
  }

  error(text: string): void {
    this.show(text, 'error');
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}

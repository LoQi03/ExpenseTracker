import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaService } from './core/pwa/pwa.service';
import { Toasts } from './shared/ui/toasts';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toasts],
  template: '<router-outlet /><app-toasts />',
})
export class App {
  // Induláskor feliratkozik a frissítésekre, a hálózati állapotra és a telepítési ajánlatra.
  protected readonly pwa = inject(PwaService);
}

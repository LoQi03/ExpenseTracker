import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ideiglenes oldal azokhoz a menüpontokhoz, amelyek a következő epicekben készülnek el. */
@Component({
  selector: 'app-coming-soon-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1 class="mb-4 text-2xl font-bold">{{ title() }}</h1>
    <div class="card bg-base-100 shadow-sm">
      <div class="card-body items-center gap-3 p-6 text-center">
        <img src="brand/logo.svg" alt="" width="64" height="64" class="rounded-2xl opacity-90" />
        <p class="text-base">Hamarosan: {{ epic() }}.</p>
      </div>
    </div>
  `,
})
export class ComingSoonPage {
  readonly title = input('');
  readonly epic = input('');
}

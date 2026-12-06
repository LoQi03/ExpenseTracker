import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Belépés és regisztráció közös, telefonra méretezett kerete (INV-7). */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pt-safe pb-safe flex min-h-dvh flex-col bg-gradient-to-b from-primary to-base-200 px-4">
      <div class="flex flex-col items-center gap-3 pb-6 pt-10 text-primary-content sm:pt-16">
        <img src="brand/logo.svg" alt="" width="72" height="72" class="rounded-2xl shadow-lg" />
        <h1 class="text-2xl font-bold">ExpenseTracker</h1>
        <p class="text-sm opacity-90">Közös és személyes kiadások egy helyen</p>
      </div>
      <div class="card mx-auto mb-8 w-full max-w-sm bg-base-100 shadow-xl">
        <div class="card-body gap-4 p-5">
          <h2 class="card-title text-xl">{{ heading() }}</h2>
          <ng-content />
        </div>
      </div>
    </div>
  `,
})
export class AuthLayout {
  readonly heading = input.required<string>();
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Tagonként állandó szín a monogramhoz (AD-6: monogramos jelölés, pl. NM, HD). */
const PALETTE = [
  'bg-emerald-600 text-white',
  'bg-amber-400 text-amber-950',
  'bg-sky-600 text-white',
  'bg-rose-500 text-white',
  'bg-violet-600 text-white',
  'bg-lime-500 text-lime-950',
  'bg-orange-500 text-white',
  // Nem teal: a fejléc háttere teal, azon eltűnne a monogram.
  'bg-fuchsia-600 text-white',
];

export function avatarColor(key: string): string {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return PALETTE[hash % PALETTE.length]!;
}

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="avatar avatar-placeholder">
      <div class="rounded-full font-semibold" [class]="colorClass()" [style.width.px]="size()" [style.height.px]="size()">
        <span [style.font-size.px]="size() * 0.4">{{ initials() }}</span>
      </div>
    </div>
  `,
})
export class Avatar {
  readonly initials = input.required<string>();
  /** A szín kulcsa (pl. felhasználó id), hogy névváltozáskor se változzon. */
  readonly colorKey = input<string>('');
  readonly size = input(40);
  protected readonly colorClass = computed(() => avatarColor(this.colorKey() || this.initials()));
}

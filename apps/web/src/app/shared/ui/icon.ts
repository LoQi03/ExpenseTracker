import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Saját, egyszerű vonalas ikonok (24×24, stroke). Külső ikonfont nincs, így offline is megjelennek. */
const ICONS = {
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3z M9 8h6 M9 12h6 M9 16h4',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4 M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z M16 14h.01',
  chart: 'M4 20V10 M10 20V4 M16 20v-7 M3 20h18',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  home: 'M3 11l9-7 9 7 M5 9.5V20h14V9.5',
  plus: 'M12 5v14 M5 12h14',
  logout: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3 M10 17l5-5-5-5 M15 12H3',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6 M20 4v5h-5',
  offline: 'M2 8.5a15 15 0 0 1 5-3 M22 8.5a15 15 0 0 0-11-4 M5 12a10 10 0 0 1 3-2 M19 12a10 10 0 0 0-5-2.6 M8.5 15.5a5 5 0 0 1 7 0 M12 19h.01 M3 3l18 18',
  key: 'M14 10a4 4 0 1 0-4.5 4 M9.5 14L3 20.5V22h3v-2h2v-2h2l1.5-1.5',
  check: 'M5 12.5l4.5 4.5L19 7',
  install: 'M12 3v12 M7 10l5 5 5-5 M5 21h14',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'eye-off': 'M3 3l18 18 M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9 M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6 M9.9 9.9a3 3 0 0 0 4.2 4.2',
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0', '[attr.aria-hidden]': 'true' },
  template: `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      [attr.width]="size()"
      [attr.height]="size()"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path [attr.d]="path()" />
    </svg>
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(24);
  protected readonly path = computed(() => ICONS[this.name()]);
}

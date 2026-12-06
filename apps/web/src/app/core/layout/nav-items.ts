import type { IconName } from '../../shared/ui/icon';

export interface NavItem {
  path: string;
  label: string;
  icon: IconName;
}

/** Story 1.2: a fő menüpontok, ebben a sorrendben (alsó dock telefonon, oldalsáv asztalon). */
export const NAV_ITEMS: NavItem[] = [
  { path: '/kiadasok', label: 'Kiadások', icon: 'receipt' },
  { path: '/szemelyes', label: 'Személyes', icon: 'wallet' },
  { path: '/kimutatas', label: 'Kimutatás', icon: 'chart' },
  { path: '/profil', label: 'Profil', icon: 'user' },
];

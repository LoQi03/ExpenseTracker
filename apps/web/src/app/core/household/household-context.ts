import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { HouseholdDto } from '@expensetracker/shared';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';

const STORAGE_KEY = 'et.activeHousehold';

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Story 2.2, AD-3: a „Háztartásaim” lista és a kiválasztott (aktív) háztartás.
 * Az aktív háztartás kliensoldali állapot; az utoljára választottat localStorage őrzi.
 */
@Injectable({ providedIn: 'root' })
export class HouseholdContext {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  readonly households = signal<HouseholdDto[]>([]);
  readonly loaded = signal(false);
  private readonly selectedId = signal<string | null>(readStored());

  /** Az aktív háztartás: a választott, ha még tag vagyok benne; különben az első. */
  readonly active = computed<HouseholdDto | null>(() => {
    const list = this.households();
    return list.find((h) => h.id === this.selectedId()) ?? list[0] ?? null;
  });

  constructor() {
    // Kijelentkezéskor ürül, belépéskor újratölt.
    effect(() => {
      if (this.auth.isLoggedIn()) void this.reload();
      else {
        this.households.set([]);
        this.loaded.set(false);
      }
    });
  }

  async reload(): Promise<HouseholdDto[]> {
    const list = await firstValueFrom(this.http.get<HouseholdDto[]>('/api/v1/me/households'));
    this.households.set(list);
    this.loaded.set(true);
    return list;
  }

  /** Betöltésre vár (pl. oldal első megnyitásakor). */
  async ensureLoaded(): Promise<HouseholdDto[]> {
    return this.loaded() ? this.households() : this.reload();
  }

  select(id: string): void {
    this.selectedId.set(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Privát mód: csak memóriában.
    }
  }

  /** Egy háztartás frissített adatainak beírása a listába (pl. átnevezés, tagváltozás után). */
  upsert(h: HouseholdDto): void {
    this.households.update((list) =>
      list.some((x) => x.id === h.id) ? list.map((x) => (x.id === h.id ? h : x)) : [...list, h],
    );
  }

  remove(id: string): void {
    this.households.update((list) => list.filter((h) => h.id !== id));
  }
}

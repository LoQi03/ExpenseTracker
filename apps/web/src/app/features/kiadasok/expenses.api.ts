import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { HouseholdExpenseDto, HouseholdExpenseRequest, Page } from '@expensetracker/shared';
import { firstValueFrom } from 'rxjs';

const API = '/api/v1';
const PAGE_SIZE = 100;

/** E03: háztartási kiadások végpontjai (AD-3: mindig a háztartás alatt). */
@Injectable({ providedIn: 'root' })
export class ExpensesApi {
  private readonly http = inject(HttpClient);

  private base(householdId: string): string {
    return `${API}/households/${householdId}/expenses`;
  }

  /** Egy hónap összes kiadása (lapozva lekérve, legújabb elöl). */
  async listMonth(householdId: string, month: string): Promise<HouseholdExpenseDto[]> {
    const all: HouseholdExpenseDto[] = [];
    for (let page = 1; ; page++) {
      const res = await firstValueFrom(
        this.http.get<Page<HouseholdExpenseDto>>(this.base(householdId), {
          params: { month, page, pageSize: PAGE_SIZE },
        }),
      );
      all.push(...res.items);
      if (res.items.length < PAGE_SIZE || all.length >= res.total) return all;
    }
  }

  get(householdId: string, id: string): Promise<HouseholdExpenseDto> {
    return firstValueFrom(this.http.get<HouseholdExpenseDto>(`${this.base(householdId)}/${id}`));
  }

  create(householdId: string, body: HouseholdExpenseRequest): Promise<HouseholdExpenseDto> {
    return firstValueFrom(this.http.post<HouseholdExpenseDto>(this.base(householdId), body));
  }

  update(householdId: string, id: string, body: HouseholdExpenseRequest): Promise<HouseholdExpenseDto> {
    return firstValueFrom(this.http.put<HouseholdExpenseDto>(`${this.base(householdId)}/${id}`, body));
  }

  remove(householdId: string, id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base(householdId)}/${id}`));
  }
}

/** „nov. 15., szo.” a kártyákon. */
export function formatExpenseDate(date: string): string {
  return new Intl.DateTimeFormat('hu-HU', { timeZone: 'UTC', month: 'short', day: 'numeric', weekday: 'short' }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { SubscriptionDto, SubscriptionRequest } from '@expensetracker/shared';
import { firstValueFrom } from 'rxjs';

/** Előfizetések (ismétlődő háztartási kiadások) végpontjai, a háztartás alatt (AD-3). */
@Injectable({ providedIn: 'root' })
export class SubscriptionsApi {
  private readonly http = inject(HttpClient);

  private base(householdId: string): string {
    return `/api/v1/households/${householdId}/subscriptions`;
  }

  list(householdId: string): Promise<SubscriptionDto[]> {
    return firstValueFrom(this.http.get<SubscriptionDto[]>(this.base(householdId)));
  }

  get(householdId: string, id: string): Promise<SubscriptionDto> {
    return firstValueFrom(this.http.get<SubscriptionDto>(`${this.base(householdId)}/${id}`));
  }

  create(householdId: string, body: SubscriptionRequest): Promise<SubscriptionDto> {
    return firstValueFrom(this.http.post<SubscriptionDto>(this.base(householdId), body));
  }

  update(householdId: string, id: string, body: SubscriptionRequest): Promise<SubscriptionDto> {
    return firstValueFrom(this.http.put<SubscriptionDto>(`${this.base(householdId)}/${id}`, body));
  }

  remove(householdId: string, id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base(householdId)}/${id}`));
  }
}

/** 1 → „havonta”, 3 → „3 havonta”, 12 → „évente”, 24 → „2 évente”. */
export function intervalLabel(months: number): string {
  if (months === 1) return 'havonta';
  if (months === 12) return 'évente';
  if (months % 12 === 0) return `${months / 12} évente`;
  return `${months} havonta`;
}

/** „2027. febr. 15.” */
export function formatLongDate(date: string): string {
  return new Intl.DateTimeFormat('hu-HU', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }).format(
    new Date(`${date}T12:00:00Z`),
  );
}

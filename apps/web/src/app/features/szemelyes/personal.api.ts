import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  monthSchema,
  todayInBudapest,
  type PersonalTransactionDto,
  type PersonalTransactionRequest,
} from '@expensetracker/shared';
import type { Observable } from 'rxjs';

const API = '/api/v1/me/transactions';

export interface PersonalTransactionList {
  month: string;
  items: PersonalTransactionDto[];
  incomeHuf: number;
  expenseHuf: number;
}

/** Érvényes `YYYY-MM` a query paraméterből, különben az aktuális budapesti hónap. */
export function monthOrCurrent(value: string | null | undefined): string {
  return value && monthSchema.safeParse(value).success ? value : todayInBudapest().slice(0, 7);
}

/** E04: személyes tételek, csak /me alatt (AD-4). */
@Injectable({ providedIn: 'root' })
export class PersonalApi {
  private readonly http = inject(HttpClient);

  list(month: string): Observable<PersonalTransactionList> {
    return this.http.get<PersonalTransactionList>(API, { params: { month } });
  }

  get(id: string): Observable<PersonalTransactionDto> {
    return this.http.get<PersonalTransactionDto>(`${API}/${id}`);
  }

  create(body: PersonalTransactionRequest): Observable<PersonalTransactionDto> {
    return this.http.post<PersonalTransactionDto>(API, body);
  }

  update(id: string, body: PersonalTransactionRequest): Observable<PersonalTransactionDto> {
    return this.http.put<PersonalTransactionDto>(`${API}/${id}`, body);
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${API}/${id}`);
  }
}

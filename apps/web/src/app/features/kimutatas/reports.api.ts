import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { MonthlyReportDto } from '@expensetracker/shared';
import type { Observable } from 'rxjs';

/** E06: számított havi kimutatás (AD-8). */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);

  monthly(month: string): Observable<MonthlyReportDto> {
    return this.http.get<MonthlyReportDto>('/api/v1/me/reports/monthly', { params: { month } });
  }
}

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type {
  CreateHouseholdRequest,
  HouseholdDto,
  HouseholdRole,
  InviteDto,
  InvitePreviewDto,
} from '@expensetracker/shared';
import type { Observable } from 'rxjs';

const API = '/api/v1';

/** E02: háztartás- és meghívó-végpontok (AD-3, AD-5). */
@Injectable({ providedIn: 'root' })
export class HouseholdsApi {
  private readonly http = inject(HttpClient);

  get(id: string): Observable<HouseholdDto> {
    return this.http.get<HouseholdDto>(`${API}/households/${id}`);
  }

  create(body: CreateHouseholdRequest): Observable<HouseholdDto> {
    return this.http.post<HouseholdDto>(`${API}/households`, body);
  }

  rename(id: string, name: string): Observable<HouseholdDto> {
    return this.http.patch<HouseholdDto>(`${API}/households/${id}`, { name });
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${API}/households/${id}`);
  }

  /** Kilépés (saját id) vagy tag eltávolítása (tulajdonos). */
  removeMember(id: string, userId: string): Observable<HouseholdDto> {
    return this.http.delete<HouseholdDto>(`${API}/households/${id}/members/${userId}`);
  }

  setRole(id: string, userId: string, role: HouseholdRole): Observable<HouseholdDto> {
    return this.http.patch<HouseholdDto>(`${API}/households/${id}/members/${userId}`, { role });
  }

  createInvite(id: string): Observable<InviteDto> {
    return this.http.post<InviteDto>(`${API}/households/${id}/invites`, null);
  }

  listInvites(id: string): Observable<InviteDto[]> {
    return this.http.get<InviteDto[]>(`${API}/households/${id}/invites`);
  }

  revokeInvite(id: string, inviteId: string): Observable<void> {
    return this.http.delete<void>(`${API}/households/${id}/invites/${inviteId}`);
  }

  previewInvite(token: string): Observable<InvitePreviewDto> {
    return this.http.get<InvitePreviewDto>(`${API}/invites/${encodeURIComponent(token)}`);
  }

  acceptInvite(token: string): Observable<HouseholdDto> {
    return this.http.post<HouseholdDto>(`${API}/invites/${encodeURIComponent(token)}/accept`, null);
  }
}

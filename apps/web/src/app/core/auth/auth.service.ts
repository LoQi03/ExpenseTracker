import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import type {
  AuthResponse,
  ChangePasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateProfileRequest,
  UserDto,
} from '@expensetracker/shared';
import { finalize, firstValueFrom, map, Observable, shareReplay } from 'rxjs';

export const AUTH_API = '/api/v1/auth';
export const PROFILE_API = '/api/v1/me/profile';

/**
 * AD-2: az access token csak memóriában él; a refresh token httpOnly cookie-ban,
 * amelyet a böngésző csak az /api/v1/auth útvonalra küld.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _user = signal<UserDto | null>(null);
  private accessToken: string | null = null;
  private refreshInFlight: Observable<string> | null = null;

  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);

  get token(): string | null {
    return this.accessToken;
  }

  /** Alkalmazásinduláskor: ha van érvényes refresh cookie, visszaállítja a munkamenetet. */
  async restoreSession(): Promise<void> {
    try {
      await firstValueFrom(this.refresh());
    } catch {
      this.clear();
    }
  }

  register(body: RegisterRequest): Observable<UserDto> {
    return this.http
      .post<AuthResponse>(`${AUTH_API}/register`, body, { withCredentials: true })
      .pipe(map((res) => this.apply(res)));
  }

  login(body: LoginRequest): Observable<UserDto> {
    return this.http
      .post<AuthResponse>(`${AUTH_API}/login`, body, { withCredentials: true })
      .pipe(map((res) => this.apply(res)));
  }

  /** Egyszerre csak egy frissítés fut; a párhuzamos kérések ugyanarra várnak. */
  refresh(): Observable<string> {
    this.refreshInFlight ??= this.http
      .post<AuthResponse>(`${AUTH_API}/refresh`, null, { withCredentials: true })
      .pipe(
        map((res) => {
          this.apply(res);
          return res.accessToken;
        }),
        finalize(() => (this.refreshInFlight = null)),
        shareReplay(1),
      );
    return this.refreshInFlight;
  }

  changePassword(body: ChangePasswordRequest): Observable<UserDto> {
    return this.http
      .post<AuthResponse>(`${AUTH_API}/change-password`, body, { withCredentials: true })
      .pipe(map((res) => this.apply(res)));
  }

  updateProfile(body: UpdateProfileRequest): Observable<UserDto> {
    return this.http.patch<UserDto>(PROFILE_API, body).pipe(
      map((user) => {
        this._user.set(user);
        return user;
      }),
    );
  }

  logout(): void {
    this.http.post(`${AUTH_API}/logout`, null, { withCredentials: true }).subscribe({ error: () => undefined });
    this.clear();
    void this.router.navigateByUrl('/belepes', { replaceUrl: true });
  }

  /** Lejárt munkamenet: vissza a belépéshez, majd utána az eredeti oldalra. */
  sessionExpired(returnUrl: string): void {
    this.clear();
    void this.router.navigate(['/belepes'], { queryParams: { returnUrl } });
  }

  private apply(res: AuthResponse): UserDto {
    this.accessToken = res.accessToken;
    this._user.set(res.user);
    return res.user;
  }

  private clear(): void {
    this.accessToken = null;
    this._user.set(null);
  }
}

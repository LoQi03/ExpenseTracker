import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { AuthResponse } from '@expensetracker/shared';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const session = (token: string): AuthResponse => ({
  accessToken: token,
  expiresIn: 900,
  user: {
    id: '1',
    name: 'Nagy Máté',
    email: 'mate@pelda.hu',
    initials: 'NM',
    monthlyIncomeHuf: null,
    createdAt: '',
    updatedAt: '',
  },
});

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => backend.verify());

  function loginAs(token: string) {
    auth.login({ email: 'mate@pelda.hu', password: 'x' }).subscribe();
    backend.expectOne('/api/v1/auth/login').flush(session(token));
  }

  it('adds the bearer token to API calls but not to registration', () => {
    loginAs('A');
    http.get('/api/v1/me/profile').subscribe();
    expect(backend.expectOne('/api/v1/me/profile').request.headers.get('Authorization')).toBe('Bearer A');
    auth.register({ name: 'X', email: 'x@pelda.hu', password: 'Jelszo123' }).subscribe();
    expect(backend.expectOne('/api/v1/auth/register').request.headers.has('Authorization')).toBe(false);
  });

  it('refreshes once on 401 and retries with the new token', () => {
    loginAs('A');
    let result: unknown;
    http.get('/api/v1/me/profile').subscribe((r) => (result = r));
    backend.expectOne('/api/v1/me/profile').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/v1/auth/refresh').flush(session('B'));
    const retry = backend.expectOne('/api/v1/me/profile');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer B');
    retry.flush({ ok: true });
    expect(result).toEqual({ ok: true });
  });

  it('sends the user to the login page when the refresh fails', () => {
    loginAs('A');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get('/api/v1/me/profile').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/me/profile').flush(null, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne('/api/v1/auth/refresh').flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/belepes'], { queryParams: { returnUrl: '/' } });
  });
});

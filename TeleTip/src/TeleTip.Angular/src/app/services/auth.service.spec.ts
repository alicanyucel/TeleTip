import { environment } from '../environments/environment';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { AuthResponse } from '../models/auth.model';
import { AuthService } from './auth.service';
import { ErrorService } from './error.service';
import { authGuard } from '../guard/auth.guard';
import { provideRouter, Router } from '@angular/router';

function response(expiresIn: number): AuthResponse {
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const payload = btoa(JSON.stringify({ exp }));
  return {
    accessToken: `header.${payload}.signature`,
    tokenType: 'Bearer',
    expiresAtUtc: new Date(exp * 1000).toISOString(),
    userId: 'user-id',
    email: 'test@example.com',
    firstName: 'Test',
    lastName: 'User',
    role: 'Patient'
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ErrorService, useValue: { show: vi.fn() } }
      ]
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('stores the login response and sends its token only to the API', () => {
    const user = response(3600);
    service.login({ email: user.email, password: 'password' }).subscribe();
    const login = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(login.request.headers.has('Authorization')).toBe(false);
    login.flush(user);
    expect(service.session()).toEqual(user);

    TestBed.inject(HttpClient).get(`${environment.apiUrl}/dashboard/summary`).subscribe();
    const api = http.expectOne(`${environment.apiUrl}/dashboard/summary`);
    expect(api.request.headers.get('Authorization')).toBe(`Bearer ${user.accessToken}`);
    api.flush({});

    TestBed.inject(HttpClient).get('https://example.com/data').subscribe();
    const external = http.expectOne('https://example.com/data');
    expect(external.request.headers.has('Authorization')).toBe(false);
    external.flush({});
  });

  it('rejects expired tokens and removes expired stored sessions', () => {
    sessionStorage.setItem('teletip.session', JSON.stringify(response(-60)));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient()] });
    const auth = TestBed.inject(AuthService);
    expect(auth.getToken()).toBeNull();
    expect(sessionStorage.getItem('teletip.session')).toBeNull();
  });

  it('clears the session when an authenticated API request returns 401', () => {
    service.login({ email: 'test@example.com', password: 'password' }).subscribe();
    http.expectOne(`${environment.apiUrl}/auth/login`).flush(response(3600));
    TestBed.inject(HttpClient).get(`${environment.apiUrl}/dashboard/summary`).subscribe({ error: () => {} });
    http.expectOne(`${environment.apiUrl}/dashboard/summary`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(service.session()).toBeNull();
    expect(sessionStorage.getItem('teletip.session')).toBeNull();
  });

  it('only makes demo available in development on loopback hosts', () => {
    const original = environment.enableDemo;
    try {
      environment.enableDemo = true;
      vi.stubGlobal('window', { location: { hostname: 'localhost' } });
      expect(service.demoAvailable).toBe(true);
      vi.stubGlobal('window', { location: { hostname: '127.0.0.1' } });
      expect(service.demoAvailable).toBe(true);
      vi.stubGlobal('window', { location: { hostname: 'example.com' } });
      expect(service.demoAvailable).toBe(false);
      vi.stubGlobal('window', { location: { hostname: 'localhost' } });
      environment.enableDemo = false;
      expect(service.demoAvailable).toBe(false);
      expect(() => service.startDemo()).toThrow();
    } finally {
      environment.enableDemo = original;
      vi.unstubAllGlobals();
    }
  });

  it('ignores a demo marker when demo is unavailable', () => {
    sessionStorage.setItem('teletip.demo', '1');
    vi.spyOn(AuthService.prototype, 'demoAvailable', 'get').mockReturnValue(false);
    try {
      const restored = new AuthService(TestBed.inject(HttpClient));
      expect(restored.isDemo()).toBe(false);
      expect(restored.session()).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('allows demo navigation without a token and blocks HTTP requests', () => {
    const availability = vi.spyOn(AuthService.prototype, 'demoAvailable', 'get').mockReturnValue(true);
    service.startDemo();
    expect(service.getToken()).toBeNull();
    expect(service.session()?.role).toBe('Doctor');
    const restored = new AuthService(TestBed.inject(HttpClient));
    expect(restored.isDemo()).toBe(true);
    expect(restored.getToken()).toBeNull();
    const state = TestBed.inject(Router).routerState.snapshot;
    const route = state.root;
    route.data = { roles: ['Doctor'] };
    expect(TestBed.runInInjectionContext(() => authGuard(route, state))).toBe(true);
    let error: unknown;
    TestBed.inject(HttpClient).get(`${environment.apiUrl}/dashboard/summary`).subscribe({ error: e => error = e });
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).error).toContain('Demo modunda');
    http.expectNone(`${environment.apiUrl}/dashboard/summary`);
    TestBed.inject(HttpClient).get('https://example.com/data').subscribe({ error: () => {} });
    http.expectNone('https://example.com/data');
    expect(service.isDemo()).toBe(true);
    service.logout();
    expect(sessionStorage.getItem('teletip.demo')).toBeNull();
    expect(service.session()).toBeNull();
    availability.mockRestore();
  });
});

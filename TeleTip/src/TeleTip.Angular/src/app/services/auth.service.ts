import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { jwtDecode } from 'jwt-decode';
import { tap } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest } from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly storageKey = 'teletip.session';
  readonly session = signal<AuthResponse | null>(this.readSession());

  constructor(private readonly http: HttpClient) {}

  login(request: LoginRequest) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, request)
      .pipe(tap(response => this.saveSession(response)));
  }

  register(request: RegisterRequest) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, request)
      .pipe(tap(response => this.saveSession(response)));
  }

  getToken(): string | null {
    const session = this.session();
    if (!session) return null;
    if (!this.isValidSession(session)) {
      this.logout();
      return null;
    }
    return session.accessToken;
  }

  logout(): void {
    sessionStorage.removeItem(this.storageKey);
    this.session.set(null);
  }

  private saveSession(response: AuthResponse): void {
    if (!this.isValidSession(response)) {
      throw new Error('Sunucudan geçerli bir oturum alınamadı.');
    }
    sessionStorage.setItem(this.storageKey, JSON.stringify(response));
    this.session.set(response);
  }

  private readSession(): AuthResponse | null {
    const stored = sessionStorage.getItem(this.storageKey);
    if (!stored) return null;
    try {
      const session: AuthResponse = JSON.parse(stored);
      if (this.isValidSession(session)) return session;
    } catch {
      // Discard malformed session data.
    }
    sessionStorage.removeItem(this.storageKey);
    return null;
  }

  private isValidSession(session: AuthResponse): boolean {
    try {
      const claims = jwtDecode(session.accessToken);
      return typeof claims.exp === 'number' && claims.exp * 1000 > Date.now()
        && Date.parse(session.expiresAtUtc) > Date.now()
        && ['Patient', 'Doctor', 'Operator'].includes(session.role);
    } catch {
      return false;
    }
  }
}

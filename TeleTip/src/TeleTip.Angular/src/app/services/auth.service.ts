import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { jwtDecode } from 'jwt-decode';
import { tap } from 'rxjs';
import { environment } from '../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest } from '../models/auth.model';

export interface QrSessionCreated {
  sessionId: string;
  secret: string;
  expiresAtUtc: string;
}

export interface QrSessionStatus {
  status: 'Pending' | 'Approved' | 'Expired';
  expiresAtUtc?: string | null;
  auth?: AuthResponse | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly storageKey = 'teletip.session';
  private readonly demoKey = 'teletip.demo';
  readonly isDemo = signal(this.demoAvailable && sessionStorage.getItem(this.demoKey) === '1');
  readonly session = signal<AuthResponse | null>(this.isDemo() ? this.demoSession() : this.readSession());

  constructor(private readonly http: HttpClient) {}

  get demoAvailable(): boolean {
    return environment.enableDemo && ['localhost', '127.0.0.1', '[::1]', '::1'].includes(window.location.hostname);
  }

  startDemo(): void {
    if (!this.demoAvailable) throw new Error('Demo yalnızca yerel geliştirme ortamında kullanılabilir.');
    sessionStorage.setItem(this.demoKey, '1');
    this.isDemo.set(true);
    this.session.set(this.demoSession());
  }

  login(request: LoginRequest) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, { tenantSlug: this.tenantSlug || undefined, ...request })
      .pipe(tap(response => this.saveSession(response)));
  }

  register(request: RegisterRequest) {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, { tenantSlug: this.tenantSlug || undefined, ...request })
      .pipe(tap(response => this.saveSession(response)));
  }

  get tenantSlug(): string {
    return localStorage.getItem('teletip.tenant') ?? '';
  }

  setTenantSlug(slug: string): void {
    const value = slug.trim().toLowerCase();
    if (value) localStorage.setItem('teletip.tenant', value);
    else localStorage.removeItem('teletip.tenant');
  }

  createQrSession() {
    return this.http.post<QrSessionCreated>(`${environment.apiUrl}/auth/qr-session`, {});
  }

  getQrSessionStatus(sessionId: string) {
    return this.http.get<QrSessionStatus>(`${environment.apiUrl}/auth/qr-session/${encodeURIComponent(sessionId)}`);
  }

  approveQrSession(sessionId: string, secret: string) {
    return this.http.post<{ status: string }>(`${environment.apiUrl}/auth/qr-session/${encodeURIComponent(sessionId)}/approve`, { secret });
  }

  completeQrLogin(response: AuthResponse): void {
    this.saveSession(response);
  }

  getToken(): string | null {
    if (this.isDemo()) return null;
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
    sessionStorage.removeItem(this.demoKey);
    this.isDemo.set(false);
    this.session.set(null);
  }

  private saveSession(response: AuthResponse): void {
    if (!this.isValidSession(response)) {
      throw new Error('Sunucudan geçerli bir oturum alınamadı.');
    }
    sessionStorage.removeItem(this.demoKey);
    this.isDemo.set(false);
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
        && ['Patient', 'Doctor', 'Operator', 'Admin'].includes(session.role);
    } catch {
      return false;
    }
  }

  private demoSession(): AuthResponse {
    return { accessToken: '', tokenType: '', expiresAtUtc: '', userId: '', email: '',
      firstName: 'Demo', lastName: 'Doktor', role: 'Doctor' };
  }
}

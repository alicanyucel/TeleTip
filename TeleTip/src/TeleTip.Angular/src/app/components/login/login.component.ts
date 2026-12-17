import { ChangeDetectorRef, Component, OnDestroy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { TimeoutError, timeout } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ErrorService } from '../../services/error.service';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnDestroy {
  email = '';
  password = '';
  tenant = '';
  loading = false;
  mode: 'password' | 'qr' = 'password';
  qrLoading = false;
  qrExpired = false;
  qrError = '';
  qrDataUrl = '';
  qrSessionId = '';
  qrSecret = '';
  qrSecondsLeft = 120;
  qrTotalSeconds = 120;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    public readonly auth: AuthService,
    private readonly errors: ErrorService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly language: LanguageService,
  ) {
    this.tenant = auth.tenantSlug;
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  setMode(mode: 'password' | 'qr'): void {
    this.mode = mode;
    if (mode === 'qr') {
      this.startQrSession();
    } else {
      this.stopPolling();
    }
  }

  get qrUsesLoopbackAddress(): boolean {
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(window.location.hostname);
  }

  startQrSession(): void {
    if (this.qrLoading) return;
    this.stopPolling();
    this.qrLoading = true;
    this.qrExpired = false;
    this.qrError = '';
    this.qrDataUrl = '';
    this.qrSessionId = '';
    this.qrSecret = '';
    this.auth.createQrSession().pipe(timeout({ first: 10_000 })).subscribe({
      next: async session => {
        if (this.mode !== 'qr') {
          this.qrLoading = false;
          return;
        }
        this.qrSessionId = session.sessionId;
        this.qrSecret = session.secret;
        const seconds = Math.max(10, Math.round((Date.parse(session.expiresAtUtc) - Date.now()) / 1000) || 120);
        this.qrTotalSeconds = seconds;
        this.qrSecondsLeft = seconds;
        const approveUrl = `${window.location.origin}/qr-approve?session=${encodeURIComponent(session.sessionId)}&secret=${encodeURIComponent(session.secret)}`;
        try {
          const QRCode = await import('qrcode');
          this.qrDataUrl = await QRCode.toDataURL(approveUrl, {
            width: 320,
            margin: 4,
            errorCorrectionLevel: 'M'
          });
        } catch {
          this.qrDataUrl = '';
          this.qrError = this.language.translate('QR kodu görüntüsü oluşturulamadı. Yeniden deneyin.');
          this.qrLoading = false;
          this.qrExpired = true;
          this.changeDetector.markForCheck();
          return;
        }
        this.qrLoading = false;
        this.changeDetector.markForCheck();
        this.pollTimer = setInterval(() => this.pollQrStatus(), 2000);
        this.countdownTimer = setInterval(() => {
          if (this.qrSecondsLeft > 0) this.qrSecondsLeft--;
          if (this.qrSecondsLeft <= 0) {
            this.stopPolling();
            this.qrExpired = true;
          }
          this.changeDetector.markForCheck();
        }, 1000);
      },
      error: (error: unknown) => {
        this.qrLoading = false;
        this.qrExpired = true;
        this.qrError = this.qrRequestError(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  private pollQrStatus(): void {
    if (!this.qrSessionId || this.mode !== 'qr') return;
    this.auth.getQrSessionStatus(this.qrSessionId).subscribe({
      next: status => {
        if (status.status === 'Approved' && status.auth) {
          this.stopPolling();
          this.auth.completeQrLogin(status.auth);
          this.navigateAfterLogin();
        } else if (status.status === 'Expired') {
          this.stopPolling();
          this.qrExpired = true;
          this.qrError = '';
          this.changeDetector.markForCheck();
        }
      },
      error: error => {
        this.stopPolling();
        this.qrExpired = true;
        this.qrError = this.qrRequestError(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  private qrRequestError(error: unknown): string {
    if (error instanceof TimeoutError) return this.language.translate('QR oturumu API’den zamanında yanıt alamadı. Sunucuyu kontrol edip yeniden deneyin.');
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return this.language.translate('API sunucusuna ulaşılamıyor. Sunucuyu kontrol edip yeniden deneyin.');
      if (error.status === 429) return this.language.translate('Çok fazla QR isteği gönderildi. Biraz bekleyip yeniden deneyin.');
      return this.language.translate('QR oturumu oluşturulamadı (HTTP {status}). Yeniden deneyin.').replace('{status}', String(error.status));
    }
    return this.language.translate('QR oturumu oluşturulamadı. Yeniden deneyin.');
  }

  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  get qrTimeLabel(): string {
    const m = Math.floor(this.qrSecondsLeft / 60);
    const s = this.qrSecondsLeft % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  private navigateAfterLogin(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    void this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/dashboard');
  }

  enterDemo(): void {
    if (!this.auth.demoAvailable || this.loading) return;
    this.stopPolling();
    this.auth.startDemo();
    void this.router.navigateByUrl('/dashboard');
  }

  submit(): void {
    if (this.loading) return;
    this.loading = true;
    this.auth.setTenantSlug(this.tenant);
    this.auth.login({ email: this.email, password: this.password }).subscribe({
      next: () => {
        this.loading = false;
        this.changeDetector.markForCheck();
        this.navigateAfterLogin();
      },
      error: (error: unknown) => {
        this.loading = false;
        this.changeDetector.markForCheck();
        if (!(error instanceof HttpErrorResponse)) this.errors.show(error);
      }
    });
  }
}

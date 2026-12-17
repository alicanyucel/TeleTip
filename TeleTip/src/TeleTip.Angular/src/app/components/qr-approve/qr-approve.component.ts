import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-qr-approve',
  imports: [FormsModule, RouterLink],
  styles: [`
    .qr-approve-card { display: grid; gap: 1rem; }
    .user-chip { display: flex; align-items: center; gap: .65rem; padding: .75rem .9rem; border-radius: 10px; background: var(--page-bg); border: 1px solid var(--border); }
    .user-chip i { color: var(--accent); font-size: 1.2rem; }
  `],
  template: `
    <section class="auth-card qr-approve-card">
      <a routerLink="/dashboard">← Genel bakış</a>
      <h1><i class="fa-solid fa-qrcode" aria-hidden="true"></i> QR Girişi Onayla</h1>
      @if (!auth.session() || auth.isDemo()) {
        <p class="notice">QR girişini onaylamak için önce bu cihazda gerçek hesabınızla giriş yapmalısınız.</p>
        <a class="primary" style="text-align:center;text-decoration:none" [routerLink]="['/login']" [queryParams]="{ returnUrl: currentUrl }">Giriş sayfasına git</a>
      } @else if (approved) {
        <p class="notice"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Giriş onaylandı! Diğer cihazınızda oturum açıldı.</p>
        <a class="action-link" routerLink="/dashboard">Genel bakışa dön</a>
      } @else {
        @if (auth.session(); as user) {
          <div class="user-chip">
            <i class="fa-solid fa-user-shield" aria-hidden="true"></i>
            <div>
              <strong>{{ user.firstName }} {{ user.lastName }}</strong>
              <div class="muted">{{ user.email }} · {{ user.role }}</div>
            </div>
          </div>
        }
        @if (approveError) { <p role="alert">{{ approveError }}</p> }
        <form #form="ngForm" (ngSubmit)="form.valid && approve()">
          <label>QR Oturum Kodu
            <input name="sessionId" [(ngModel)]="sessionId" required autocomplete="off">
          </label>
          <label>Doğrulama Anahtarı
            <input name="secret" [(ngModel)]="secret" required autocomplete="off">
          </label>
          <button type="submit" class="primary" [disabled]="form.invalid || busy">
            <i class="fa-solid fa-check-double" aria-hidden="true"></i> {{ busy ? 'Onaylanıyor…' : 'Girişi Onayla' }}
          </button>
        </form>
      }
    </section>
  `
})
export class QrApproveComponent implements OnInit {
  sessionId = '';
  secret = '';
  busy = false;
  approved = false;
  approveError = '';
  currentUrl = '/qr-approve';

  constructor(
    public readonly auth: AuthService,
    private readonly route: ActivatedRoute,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.sessionId = params.get('session') ?? '';
    this.secret = params.get('secret') ?? '';
    if (this.sessionId && this.secret) {
      this.currentUrl = `/qr-approve?session=${encodeURIComponent(this.sessionId)}&secret=${encodeURIComponent(this.secret)}`;
    }
  }

  approve(): void {
    const sessionId = this.sessionId.trim();
    const secret = this.secret.trim();
    if (!sessionId || !secret || this.busy) return;
    this.busy = true;
    this.approveError = '';
    this.auth.approveQrSession(sessionId, secret).subscribe({
      next: () => {
        this.busy = false;
        this.approved = true;
        this.toastr.success('QR girişi onaylandı.');
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.busy = false;
        this.approveError = this.approveErrorMessage(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  private approveErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'QR giriş talebi onaylanamadı. Yeniden deneyin.';
    if (error.status === 0) return 'Sunucuya bağlanılamadı. Ağ bağlantınızı kontrol edip yeniden deneyin.';
    if (error.status === 400) return 'QR doğrulama bilgisi geçersiz. Giriş ekranından yeni bir QR kod oluşturun.';
    if (error.status === 401 || error.status === 403) return 'Onay için bu cihazda hesabınıza giriş yapın.';
    if (error.status === 404) return 'QR oturumu süresi dolmuş. Giriş ekranından yeni kod oluşturun.';
    return `QR giriş talebi onaylanamadı (HTTP ${error.status}).`;
  }
}

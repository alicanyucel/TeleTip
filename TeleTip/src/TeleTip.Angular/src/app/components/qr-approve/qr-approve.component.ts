import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-qr-approve',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="auth-card">
      <a routerLink="/dashboard">← Genel bakış</a>
      <h1>QR Girişi Onayla</h1>
      @if (!auth.session() || auth.isDemo()) {
        <p class="notice">QR girişini onaylamak için önce bu cihazda gerçek hesabınızla giriş yapmalısınız.</p>
        <a class="action-link" [routerLink]="['/login']" [queryParams]="{ returnUrl: currentUrl }">Giriş sayfasına git</a>
      } @else if (approved) {
        <p class="notice"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Giriş onaylandı. Diğer cihazınızda oturum açıldı.</p>
      } @else {
        <p>Oturumunuz: <strong>{{ auth.session()?.email }}</strong></p>
        <form #form="ngForm" (ngSubmit)="form.valid && approve()">
          <label>QR Oturum Kodu
            <input name="sessionId" [(ngModel)]="sessionId" required autocomplete="off">
          </label>
          <label>Doğrulama Anahtarı
            <input name="secret" [(ngModel)]="secret" required autocomplete="off">
          </label>
          <button type="submit" class="primary" [disabled]="form.invalid || busy">
            {{ busy ? 'Onaylanıyor…' : 'Girişi Onayla' }}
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
    this.auth.approveQrSession(sessionId, secret).subscribe({
      next: () => {
        this.busy = false;
        this.approved = true;
        this.toastr.success('QR girişi onaylandı.');
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.busy = false;
        this.changeDetector.markForCheck();
      }
    });
  }
}

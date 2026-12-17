import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EmergencyCapsuleIssued, EmergencyCapsuleService } from '../../services/emergency-capsule.service';

@Component({
  selector: 'app-emergency-capsule-issue',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink],
  styles: [`
    :host { display:block; }
    .capsule { display:grid; gap:.75rem; padding:1rem; border:1px solid var(--notice-border); border-radius:10px; background:var(--notice-bg); }
    .token { display:block; padding:.75rem; border-radius:8px; background:var(--surface); overflow-wrap:anywhere; font-family:monospace; user-select:all; }
    .error { color:var(--danger); }
  `],
  template: `
    @if (incidentOpen) {
      <section class="capsule" aria-labelledby="capsule-title">
        <h3 id="capsule-title">{{ "Tek kullanımlık acil durum paylaşımı" | t }}</h3>
        <p>{{ "Bu işlem yalnızca temel acil durum özetini paylaşan bir belirteç oluşturur. Belirteç 1–10 dakika içinde sona erer ve yalnızca bir kez kullanılabilir. Bu uygulama 112'yi aramaz." | t }}</p>
        @if (!issued) {
          <label>{{ "Geçerlilik süresi" | t }}
            <select [value]="lifetimeMinutes" (change)="setLifetime($event)" [disabled]="loading">
              <option value="1">{{ "1 dakika" | t }}</option><option value="3">{{ "3 dakika" | t }}</option>
              <option value="5">{{ "5 dakika" | t }}</option><option value="10">{{ "10 dakika" | t }}</option>
            </select>
          </label>
          <label><input type="checkbox" name="confirmShare" [(ngModel)]="confirmed" [disabled]="loading">
            {{ "Acil durum profilimdeki sınırlı bilgilerin, bu tek kullanımlık belirteci verdiğim kişi tarafından görüntülenmesini onaylıyorum." | t }}</label>
          <button type="button" (click)="issue()" [disabled]="loading || !confirmed">
            {{ loading ? ("Belirteç hazırlanıyor…" | t) : ("Onayla ve tek kullanımlık belirteç oluştur" | t) }}
          </button>
        } @else {
          <p>{{ "Bu belirteç yalnızca bu ekranda tutulur. URL'ye, mesaja veya herkese açık bir yere koymayın; güvenilir kişiye güvenli biçimde iletin." | t }}</p>
          <strong>{{ "Son kullanma:" | t }} {{ issued.expiresAtUtc | date:'dd.MM.yyyy HH:mm:ss' }}</strong>
          <code class="token" [attr.aria-label]="&quot;Tek kullanımlık acil durum belirteci&quot; | t">{{ issued.token }}</code>
          <div class="toolbar">
            <button type="button" (click)="copyToken()">{{ "Belirteci kopyala" | t }}</button>
            <button type="button" (click)="clear()">{{ "Belirteci ekrandan kaldır" | t }}</button>
          </div>
          <a routerLink="/emergency/handoff">{{ "Alıcı bu sayfada belirteci kullanabilir" | t }}</a>
        }
        @if (error) { <p class="error" role="alert">{{ error }}</p> }
        @if (message) { <p role="status">{{ message }}</p> }
      </section>
    }
  `
})
export class EmergencyCapsuleIssueComponent implements OnChanges {
  private readonly language = inject(LanguageService);
  @Input({ required: true }) incidentId = '';
  @Input() incidentOpen = false;
  lifetimeMinutes = 5;
  confirmed = false;
  loading = false;
  issued: EmergencyCapsuleIssued | null = null;
  private errorKey = '';
  private messageKey = '';
  get error(): string { return this.language.translate(this.errorKey); }
  set error(value: string) { this.errorKey = value; }
  get message(): string { return this.language.translate(this.messageKey); }
  set message(value: string) { this.messageKey = value; }

  constructor(private readonly api: EmergencyCapsuleService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnChanges(): void {
    this.issued = null; this.confirmed = false; this.error = ''; this.message = '';
  }

  setLifetime(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if ([1, 3, 5, 10].includes(value)) this.lifetimeMinutes = value;
  }

  issue(): void {
    if (!this.incidentId || !this.confirmed || this.loading || this.issued) return;
    this.loading = true; this.error = ''; this.message = '';
    this.api.issue(this.incidentId, this.lifetimeMinutes, true).subscribe({
      next: result => { this.issued = result; this.loading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        this.error = status === 403
          ? 'Paylaşım ayarı kapalı veya bu işlem için yetkiniz yok. Acil profil paylaşım ayarlarını kontrol edin.'
          : status === 409
            ? 'Bu acil durum kaydı kapalı olduğu için yeni belirteç oluşturulamaz.'
            : 'Belirteç oluşturulamadı. Bağlantıyı ve acil profil paylaşım ayarlarını kontrol edin.';
        this.loading = false; this.changeDetector.markForCheck();
      }
    });
  }

  async copyToken(): Promise<void> {
    if (!this.issued?.token) return;
    try {
      await navigator.clipboard.writeText(this.issued.token);
      this.message = 'Belirteç panoya kopyalandı; yalnızca güvenilir alıcıyla paylaşın.';
    } catch {
      this.message = 'Otomatik kopyalama kullanılamıyor. Belirteci seçip güvenli şekilde kopyalayabilirsiniz.';
    }
    this.changeDetector.markForCheck();
  }

  clear(): void { this.issued = null; this.message = ''; this.confirmed = false; this.changeDetector.markForCheck(); }
}

import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { TenantInfo, TenantPlan, TenantService } from '../../services/tenant.service';

@Component({
  selector: 'app-tenant',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  styleUrl: './tenant.component.css',
  template: `
    <main class="tenant-page">
      <header class="page-heading">
        <p class="eyebrow">{{ 'KURUM YÖNETİMİ' | t }}</p>
        <h1>{{ 'Kurum ve plan' | t }}</h1>
        <p>{{ 'Kurum bilgilerinizi, kullanımınızı ve planınızı tek yerden yönetin.' | t }}</p>
      </header>

      @if (loading) {
        <div class="state-card" role="status">{{ 'Kurum bilgileri yükleniyor…' | t }}</div>
      }
      @if (loadFailed) {
        <div class="state-card" role="alert">
          <span>{{ 'Kurum bilgileri yüklenemedi.' | t }}</span>
          <button type="button" (click)="reload()">{{ 'Tekrar dene' | t }}</button>
        </div>
      }

      @if (info; as tenant) {
        <section class="overview" aria-labelledby="organization-name">
          <div class="overview-content">
            <div class="overview-icon" aria-hidden="true"><i class="fa-solid fa-building"></i></div>
            <div>
              <p class="overview-label">{{ 'ÇALIŞMA ALANINIZ' | t }}</p>
              <h2 id="organization-name">{{ tenant.name }}</h2>
              <p class="organization-code">{{ 'Kurum kodu' | t }} <strong>{{ tenant.slug }}</strong></p>
            </div>
          </div>
          <div class="current-plan">
            <span>{{ 'Geçerli plan' | t }}</span>
            <strong>{{ planLabel(tenant.planCode, tenant.planName) }}</strong>
          </div>
        </section>

        <section class="section-block" aria-labelledby="usage-title">
          <div class="section-heading">
            <div>
              <p class="eyebrow">{{ 'GENEL BAKIŞ' | t }}</p>
              <h2 id="usage-title">{{ 'Kullanım özeti' | t }}</h2>
              <p>{{ 'Mevcut planınızdaki kapasiteyi takip edin.' | t }}</p>
            </div>
          </div>
          <div class="usage-grid">
            @for (row of usageRows(); track row.label) {
              <article class="usage-card">
                <div class="usage-heading">
                  <span class="usage-icon" aria-hidden="true"><i [class]="row.icon"></i></span>
                  <span>{{ row.label | t }}</span>
                </div>
                <p class="usage-value">{{ row.used }} <span>/ {{ row.limit === null ? ('Sınırsız' | t) : row.limit }}</span></p>
                @if (row.limit !== null) {
                  <progress [value]="row.used" [max]="row.limit" [attr.aria-label]="(row.label | t) + ': ' + row.used + ' / ' + row.limit"></progress>
                } @else {
                  <span class="unlimited-label">{{ 'Kota sınırı yok' | t }}</span>
                }
              </article>
            }
          </div>
        </section>

        <section class="section-block" aria-labelledby="plans-title">
          <div class="section-heading">
            <div>
              <p class="eyebrow">{{ 'İHTİYACINIZA UYGUN' | t }}</p>
              <h2 id="plans-title">{{ 'Planlar' | t }}</h2>
              <p>{{ 'Planların kurum kapasitesini karşılaştırın.' | t }}</p>
            </div>
          </div>
          @if (plansLoading) { <p role="status">{{ 'Planlar yükleniyor…' | t }}</p> }
          @if (plansFailed) {
            <div class="state-card" role="alert">
              <span>{{ 'Planlar yüklenemedi.' | t }}</span>
              <button type="button" (click)="loadPlans()">{{ 'Tekrar dene' | t }}</button>
            </div>
          }
          @if (!plansLoading && !plansFailed && plans.length === 0) {
            <p class="muted">{{ 'Gösterilecek plan bulunamadı.' | t }}</p>
          }
          <div class="plans-grid">
            @for (plan of plans; track plan.code) {
              <article class="plan-card" [class.current]="plan.code === tenant.planCode">
                <div class="plan-top">
                  <span class="plan-icon" aria-hidden="true"><i class="fa-solid fa-layer-group"></i></span>
                  @if (plan.code === tenant.planCode) { <span class="plan-badge">{{ 'Mevcut planınız' | t }}</span> }
                </div>
                <h3>{{ planLabel(plan.code, plan.name) }}</h3>
                <p class="plan-description">{{ 'Kurum kapasitesi' | t }}</p>
                <ul class="plan-features">
                  <li><span>{{ 'Doktor' | t }}</span><strong>{{ plan.maxDoctors === null ? ('Sınırsız' | t) : plan.maxDoctors }}</strong></li>
                  <li><span>{{ 'Hasta' | t }}</span><strong>{{ plan.maxPatients === null ? ('Sınırsız' | t) : plan.maxPatients }}</strong></li>
                  <li><span>{{ 'Cihaz' | t }}</span><strong>{{ plan.maxDevices === null ? ('Sınırsız' | t) : plan.maxDevices }}</strong></li>
                </ul>
                @if (isAdmin && plan.code !== tenant.planCode) {
                  <button type="button" class="plan-button" [disabled]="busy || loading" (click)="choosePlan(plan)">
                    {{ 'Bu plana geç' | t }} <span aria-hidden="true">→</span>
                  </button>
                }
              </article>
            }
          </div>
          @if (isAdmin) {
            <p class="plan-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> {{ 'Plan değişikliği yönetici tarafından uygulanır. Seçilen plan mevcut kullanımı karşılamalıdır.' | t }}</p>
          }
        </section>

        @if (isAdmin) {
          <div class="settings-grid">
            <section class="settings-card" aria-labelledby="branding-title">
              <div class="settings-heading">
                <span class="settings-icon" aria-hidden="true"><i class="fa-solid fa-palette"></i></span>
                <div><h2 id="branding-title">{{ 'Marka ayarları' | t }}</h2><p>{{ 'Kurumunuzun görünümünü kişiselleştirin.' | t }}</p></div>
              </div>
              <form #form="ngForm" (ngSubmit)="form.valid && save()">
                <label>{{ 'Kurum adı' | t }}
                  <input name="name" [(ngModel)]="name" required minlength="2" maxlength="200">
                </label>
                <label>{{ 'Ana renk' | t }}
                  <span class="color-field"><input type="color" name="color" [(ngModel)]="color"><span>{{ color }}</span></span>
                </label>
                <label>{{ 'Logo adresi (https)' | t }}
                  <input name="logo" [(ngModel)]="logo" maxlength="500" placeholder="https://">
                </label>
                <button class="primary" type="submit" [disabled]="form.invalid || busy || loading">{{ 'Kaydet' | t }}</button>
              </form>
            </section>

            <section class="settings-card key-card" aria-labelledby="key-title">
              <div class="settings-heading">
                <span class="settings-icon" aria-hidden="true"><i class="fa-solid fa-key"></i></span>
                <div><h2 id="key-title">{{ 'Doktor / operatör kayıt anahtarı' | t }}</h2><p>{{ 'Ekibinizi kayıt sırasında bu anahtarla davet edin.' | t }}</p></div>
              </div>
              <p class="key-label">{{ 'Kayıt anahtarı' | t }}</p>
              <code>{{ tenant.registrationKey || ('Belirtilmemiş' | t) }}</code>
              <p class="key-hint">{{ 'Anahtarı yalnızca güvendiğiniz kişilerle paylaşın.' | t }}</p>
              <button type="button" class="secondary-button" [disabled]="busy || loading" (click)="rotate()">
                <i class="fa-solid fa-rotate" aria-hidden="true"></i> {{ 'Anahtarı yenile' | t }}
              </button>
            </section>
          </div>
        }
      }
    </main>
  `
})
export class TenantComponent implements OnInit {
  info: TenantInfo | null = null;
  plans: TenantPlan[] = [];
  name = '';
  color = '#0f766e';
  logo = '';
  loading = false;
  loadFailed = false;
  plansLoading = false;
  plansFailed = false;
  busy = false;

  constructor(
    private readonly tenants: TenantService,
    private readonly auth: AuthService,
    private readonly toastr: ToastrService,
    private readonly language: LanguageService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  get isAdmin(): boolean {
    return this.auth.session()?.role === 'Admin';
  }

  planLabel(code: string, name: string): string {
    if (this.language.language() !== 'en') return name;
    switch (code) {
      case 'FREE': return 'Free';
      case 'STARTER': return 'Starter';
      case 'PRO': return 'Professional';
      default: return name;
    }
  }

  ngOnInit(): void {
    this.loadPlans();
    this.reload();
  }

  loadPlans(): void {
    if (this.plansLoading) return;
    this.plansLoading = true;
    this.plansFailed = false;
    this.tenants.plans().subscribe({
      next: plans => { this.plans = plans; this.plansLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.plansLoading = false; this.plansFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  usageRows(): { label: string; icon: string; used: number; limit: number | null }[] {
    if (!this.info) return [];
    return [
      { label: 'Doktor', icon: 'fa-solid fa-user-doctor', used: this.info.usage.doctors, limit: this.info.limits.maxDoctors },
      { label: 'Hasta', icon: 'fa-solid fa-users', used: this.info.usage.patients, limit: this.info.limits.maxPatients },
      { label: 'Cihaz', icon: 'fa-solid fa-heart-pulse', used: this.info.usage.devices, limit: this.info.limits.maxDevices }
    ];
  }

  save(): void {
    if (this.busy || this.loading) return;
    this.busy = true;
    this.tenants.update({ name: this.name.trim(), primaryColor: this.color, logoUrl: this.logo.trim() || null })
      .subscribe({
        next: () => { this.busy = false; this.toastr.success(this.language.translate('Kaydedildi.')); this.reload(); },
        error: () => this.actionFailed('Kurum bilgileri kaydedilemedi.')
      });
  }

  choosePlan(plan: TenantPlan): void {
    if (this.busy || this.loading || plan.code === this.info?.planCode) return;
    this.busy = true;
    this.tenants.changePlan(plan.code).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Plan güncellendi.')); this.reload(); },
      error: (error: unknown) => this.actionFailed(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'Mevcut kullanım seçilen planın kotasını aşıyor.'
          : 'Plan güncellenemedi.'
      )
    });
  }

  rotate(): void {
    if (this.busy || this.loading) return;
    this.busy = true;
    this.tenants.rotateKey().subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Kayıt anahtarı yenilendi.')); this.reload(); },
      error: () => this.actionFailed('Kayıt anahtarı yenilenemedi.')
    });
  }

  reload(): void {
    if (this.loading) return;
    this.loading = true;
    this.loadFailed = false;
    this.tenants.current().subscribe({
      next: info => {
        this.info = info;
        this.name = info.name;
        this.color = info.primaryColor ?? '#0f766e';
        this.logo = info.logoUrl ?? '';
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; this.loadFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  private actionFailed(message: string): void {
    this.busy = false;
    this.toastr.error(this.language.translate(message));
    this.changeDetector.markForCheck();
  }
}

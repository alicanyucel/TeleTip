import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { CareActionItemsSummary, DashboardSummary } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { LanguageService } from '../../services/language.service';
import { TelecareService } from '../../services/telecare.service';

interface DashboardBar {
  label: string;
  value: number;
  height: number;
}

interface DashboardTaskSlice {
  status: number;
  label: string;
  count: number;
  percent: number;
  color: string;
}

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, TranslatePipe],
  styles: [`
    :host { display:block; }
    .dashboard { display:grid; gap:1.25rem; max-width:1100px; margin:0 auto; }
    .hero, .panel { padding:clamp(1rem, 3vw, 1.5rem); border:1px solid var(--border); border-radius:14px; background:var(--surface); box-shadow:var(--card-shadow); }
    .hero { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:1rem; background:linear-gradient(135deg, var(--surface), color-mix(in srgb, var(--accent) 7%, var(--surface))); }
    .hero h1, .hero p, .panel h2, .panel h3 { margin-top:0; }
    .hero p, .panel-intro { color:var(--muted); }
    .eyebrow { color:var(--accent); font-size:.75rem; font-weight:750; letter-spacing:.09em; }
    .refresh { min-height:2.6rem; padding:.55rem .9rem; border:1px solid var(--input-border); border-radius:10px; background:var(--button-bg); color:var(--text); font-weight:650; }
    .stats { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap:.8rem; }
    .metric { display:grid; gap:.3rem; padding:1rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .metric strong { color:var(--accent); font-size:clamp(1.7rem, 4vw, 2.25rem); line-height:1; }
    .metric span { color:var(--muted); font-size:.92rem; }
    .metric-icon { display:grid; place-items:center; width:2rem; height:2rem; margin-bottom:.3rem; border-radius:.65rem; background:color-mix(in srgb, var(--accent) 12%, var(--surface)); color:var(--accent); }
    .metric.overdue strong { color:var(--alert-text); }
    .chart-grid { display:grid; grid-template-columns:minmax(0, 1.4fr) minmax(16rem, .8fr); gap:1rem; }
    .chart-panel { min-width:0; }
    .bar-chart { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); align-items:end; gap:.65rem; min-height:14rem; padding:1rem .5rem .3rem; border-bottom:1px solid var(--border); }
    .bar-item { display:grid; grid-template-rows:1.4rem 1fr auto; justify-items:center; gap:.45rem; height:12rem; text-align:center; }
    .bar-value { color:var(--text); font-weight:750; }
    .bar-track { display:flex; align-items:flex-end; width:min(100%, 3rem); height:100%; overflow:hidden; border-radius:9px 9px 4px 4px; background:var(--page-bg); }
    .bar-fill { width:100%; min-height:0; border-radius:8px 8px 3px 3px; background:linear-gradient(180deg, #39a7b9, var(--accent)); transition:height .25s ease; }
    .bar-label { color:var(--muted); font-size:.78rem; line-height:1.2; }
    .pie-layout { display:grid; justify-items:center; gap:1rem; }
    .pie-chart { position:relative; display:grid; place-items:center; width:clamp(10rem, 40vw, 13rem); aspect-ratio:1; border-radius:50%; }
    .pie-hole { display:grid; place-content:center; width:57%; aspect-ratio:1; border-radius:50%; background:var(--surface); text-align:center; }
    .pie-hole strong { font-size:1.65rem; color:var(--text); }
    .pie-hole span { color:var(--muted); font-size:.8rem; }
    .legend { display:grid; gap:.45rem; width:100%; list-style:none; margin:0; padding:0; }
    .legend li { display:flex; align-items:center; gap:.5rem; color:var(--muted); font-size:.9rem; }
    .legend strong { margin-left:auto; color:var(--text); }
    .swatch { width:.75rem; height:.75rem; flex:none; border-radius:3px; }
    .recent-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 20rem), 1fr)); gap:1rem; }
    .recent-list { display:grid; gap:.6rem; }
    .recent-item { display:grid; gap:.3rem; padding:.8rem; border:1px solid var(--border); border-radius:9px; background:var(--page-bg); }
    .recent-item small, .recent-item time { color:var(--muted); }
    .status { width:fit-content; padding:.15rem .5rem; border:1px solid var(--border); border-radius:999px; font-size:.78rem; }
    .empty { color:var(--muted); }
    .section-heading { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:.75rem; }
    .section-heading h2, .section-heading p { margin:0; }
    .links { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 13rem), 1fr)); gap:.7rem; }
    .links a { display:flex; align-items:center; gap:.65rem; min-height:3.2rem; border-radius:11px; }
    .link-heading { margin:.5rem 0 0; color:var(--muted); font-size:.9rem; }
    @media (max-width:760px) { .chart-grid { grid-template-columns:1fr; } }
    @media (max-width:520px) {
      .hero { align-items:stretch; }
      .refresh { width:100%; }
      .bar-chart { gap:.3rem; padding-inline:0; }
      .bar-label { font-size:.68rem; }
      .legend li { font-size:.82rem; }
    }
  `],
  template: `
    <main class="dashboard">
      @if (auth.session()?.role === 'Operator') {
        <header class="hero">
          <div>
            <span class="eyebrow">{{ 'OPERASYON PANELİ' | t }}</span>
            <h1>{{ 'Merhaba' | t }}{{ auth.session()?.firstName ? ', ' + auth.session()?.firstName : '' }}</h1>
            <p>{{ 'Acil durum kayıtlarını ve operasyon araçlarını buradan yönetin.' | t }}</p>
          </div>
        </header>
        <section class="links">
          <a routerLink="/emergency"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> {{ 'Acil durum kayıtları' | t }}</a>
          <a routerLink="/personality-assessment"><i class="fa-solid fa-compass" aria-hidden="true"></i> {{ 'Kişilik eğilimleri testi' | t }}</a>
          <a routerLink="/products"><i class="fa-solid fa-box" aria-hidden="true"></i> {{ 'Ürünler' | t }}</a>
        </section>
      } @else {
        <header class="hero">
          <div>
            <span class="eyebrow">{{ (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin' ? 'KLİNİK ÇALIŞMA ALANI' : 'KİŞİSEL SAĞLIK ÖZETİ') | t }}</span>
            <h1>{{ 'Merhaba' | t }}{{ auth.session()?.firstName ? ', ' + auth.session()?.firstName : '' }}</h1>
            <p>{{ (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin' ? 'Hasta bakımınızı, yaklaşan görüşmeleri ve klinik görevlerinizi tek yerden takip edin.' : 'Görüşmelerinizi, takip görevlerinizi ve bakım bilgilerinizi tek yerde görün.') | t }}</p>
          </div>
          @if (auth.session() && !auth.isDemo()) {
            <button type="button" class="refresh" (click)="load()" [disabled]="loading"><i class="fa-solid fa-rotate" [class.fa-spin]="loading" aria-hidden="true"></i> {{ (loading ? 'Güncelleniyor…' : 'Özeti yenile') | t }}</button>
          }
        </header>
        @if (auth.isDemo()) { <p class="notice"><i class="fa-solid fa-flask" aria-hidden="true"></i> {{ 'Demo ekranı örnek veri içermez; API işlemleri devre dışıdır.' | t }}</p> }
        @if (!auth.session()) { <p class="notice">{{ 'Özet bilgilerinizi görmek için' | t }} <a routerLink="/login">{{ 'giriş yapın' | t }}</a>.</p> }
        @if (loading && !summary) { <section class="panel" role="status">{{ 'Özet bilgileriniz yükleniyor…' | t }}</section> }
        @if (failed) { <p role="alert">{{ dashboardError }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
        @if (summary; as data) {
          <section [attr.aria-label]="'Özet göstergeleri' | t">
            <div class="stats">
              @if (data.role === 'Doctor') { <article class="metric"><i class="metric-icon fa-solid fa-users" aria-hidden="true"></i><strong>{{ data.patientCount }}</strong><span>{{ 'Hastanız' | t }}</span></article> }
              <article class="metric"><i class="metric-icon fa-solid fa-calendar-check" aria-hidden="true"></i><strong>{{ data.upcomingConsultationCount }}</strong><span>{{ '7 gün içinde görüşme' | t }}</span></article>
              <article class="metric"><i class="metric-icon fa-solid fa-people-group" aria-hidden="true"></i><strong>{{ data.upcomingConferenceCount }}</strong><span>{{ '7 gün içinde bakım toplantısı' | t }}</span></article>
              <article class="metric"><i class="metric-icon fa-solid fa-list-check" aria-hidden="true"></i><strong>{{ data.openActionItemCount }}</strong><span>{{ 'Açık takip görevi' | t }}</span></article>
              <article class="metric overdue"><i class="metric-icon fa-solid fa-clock" aria-hidden="true"></i><strong>{{ data.overdueActionItemCount }}</strong><span>{{ 'Geciken görev' | t }}</span></article>
              <article class="metric"><i class="metric-icon fa-solid fa-truck-medical" aria-hidden="true"></i><strong>{{ data.activeEmergencyCount }}</strong><span>{{ 'Aktif acil durum' | t }}</span></article>
            </div>
            <p class="muted">{{ 'Son güncelleme:' | t }} {{ data.asOfUtc | date:'dd.MM.yyyy HH:mm' }}</p>
          </section>

          <section class="chart-grid" [attr.aria-label]="'Gösterge grafikleri' | t">
            <article class="panel chart-panel">
              <h2>{{ 'İş yükü görünümü' | t }}</h2>
              <p class="panel-intro">{{ 'Görüşme, bakım ve açık görev adetleri.' | t }}</p>
              <div class="bar-chart" role="img" [attr.aria-label]="barChartDescription">
                @for (bar of chartBars; track bar.label) {
                  <div class="bar-item" [attr.aria-label]="bar.label + ': ' + bar.value">
                    <span class="bar-value">{{ bar.value }}</span>
                    <span class="bar-track"><span class="bar-fill" [style.height.%]="bar.height"></span></span>
                    <span class="bar-label">{{ bar.label }}</span>
                  </div>
                }
              </div>
              <small>{{ 'Geciken görevler açık görevlerin bir alt kümesidir.' | t }}</small>
            </article>
            <article class="panel chart-panel">
              <h2>{{ 'Takip görevlerinin durumu' | t }}</h2>
              <p class="panel-intro">{{ 'Görev durumlarının toplam içindeki yüzdesi.' | t }}</p>
              @if (taskSummaryLoading && !taskSummary) { <p role="status">{{ 'Görev dağılımı yükleniyor…' | t }}</p> }
              @if (taskSummaryFailed) { <p role="alert">{{ taskSummaryError }} <button type="button" (click)="loadTaskSummary()">{{ 'Yeniden dene' | t }}</button></p> }
              @if (taskSummary && totalTasks > 0) {
                <div class="pie-layout">
                  <div class="pie-chart" role="img" [style.background]="taskPieBackground" [attr.aria-label]="taskPieDescription">
                    <div class="pie-hole"><strong>{{ totalTasks }}</strong><span>{{ 'toplam görev' | t }}</span></div>
                  </div>
                  <ul class="legend">
                    @for (slice of taskSlices; track slice.status) {
                      @if (slice.count > 0) {
                        <li><span class="swatch" [style.background]="slice.color"></span>{{ slice.label }}<strong>{{ slice.count }} · {{ slice.percent | number:'1.0-0' }}%</strong></li>
                      }
                    }
                  </ul>
                </div>
                <p class="muted">{{ 'Geciken açık görev:' | t }} {{ taskSummary.overdueOpenItems }}</p>
              } @else if (taskSummary && !taskSummaryLoading && !taskSummaryFailed) {
                <p class="empty">{{ 'Henüz takip görevi bulunmuyor.' | t }}</p>
              }
            </article>
          </section>

          <section class="recent-grid">
            <article class="panel">
              <div class="section-heading"><div><h2>{{ 'Öncelikli takip görevleri' | t }}</h2><p class="panel-intro">{{ 'Açık ve devam eden görevlerden ilk 10 kayıt.' | t }}</p></div><a routerLink="/care-tasks">{{ 'Tüm görevler' | t }}</a></div>
              @if (!data.recentActionItems?.length) { <p class="empty">{{ 'Öncelikli görev bulunmuyor.' | t }}</p> }
              <div class="recent-list">
                @for (task of data.recentActionItems ?? []; track task.id) {
                  <article class="recent-item">
                    <strong>{{ task.description }}</strong>
                    <span class="status">{{ taskStatusLabel(task.status) }}</span>
                    <small>{{ task.dueAt ? (('Son tarih:' | t) + ' ' + (task.dueAt | date:'dd.MM.yyyy')) : ('Son tarih belirlenmemiş' | t) }}</small>
                  </article>
                }
              </div>
            </article>
            <article class="panel">
              <div class="section-heading"><div><h2>{{ 'Bakım toplantıları' | t }}</h2><p class="panel-intro">{{ 'Son bakım toplantılarınız.' | t }}</p></div><a routerLink="/care-conferences">{{ 'Toplantılara git' | t }}</a></div>
              @if (!data.recentConferences?.length) { <p class="empty">{{ 'Toplantı kaydı bulunmuyor.' | t }}</p> }
              <div class="recent-list">
                @for (conference of data.recentConferences ?? []; track conference.id) {
                  <article class="recent-item"><strong>{{ conference.title }}</strong><time>{{ conference.scheduledAt | date:'dd.MM.yyyy HH:mm' }}</time></article>
                }
              </div>
            </article>
            @if (data.activeEmergencyCount > 0) {
              <article class="panel">
                <div class="section-heading"><div><h2>{{ 'Aktif acil durumlar' | t }}</h2><p class="panel-intro">{{ 'Açık acil durum kayıtları.' | t }}</p></div><a routerLink="/emergency">{{ 'Acil durumlara git' | t }}</a></div>
                <div class="recent-list">
                  @for (incident of data.activeEmergencies ?? []; track incident.id) {
                    <article class="recent-item"><strong>{{ 'Acil durum kaydı' | t }}</strong><time>{{ incident.createdAt | date:'dd.MM.yyyy HH:mm' }}</time><small>{{ 'Durum kodu:' | t }} {{ incident.status }}</small></article>
                  }
                </div>
              </article>
            }
          </section>
        }

        <section class="panel">
          <div class="section-heading"><div><h2>{{ 'Hızlı erişim' | t }}</h2><p class="panel-intro">{{ 'Sık kullandığınız sayfalara buradan ulaşın.' | t }}</p></div></div>
          <h3 class="link-heading">{{ 'Sağlık hizmetleri' | t }}</h3>
          <div class="links">
            <a routerLink="/profile"><i class="fa-solid fa-user" aria-hidden="true"></i> {{ 'Profilim' | t }}</a>
            <a routerLink="/emergency"><i class="fa-solid fa-truck-medical" aria-hidden="true"></i> {{ 'Acil durum kayıtları' | t }}</a>
            <a routerLink="/doctors"><i class="fa-solid fa-user-doctor" aria-hidden="true"></i> {{ 'Doktorlar' | t }}</a>
            <a routerLink="/consultations"><i class="fa-solid fa-calendar" aria-hidden="true"></i> {{ 'Görüşmeler' | t }}</a>
            <a routerLink="/waitlist"><i class="fa-solid fa-clock" aria-hidden="true"></i> {{ 'Görüşme bekleme listesi' | t }}</a>
            <a routerLink="/measurements"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> {{ 'Ölçümler' | t }}</a>
            <a routerLink="/measurement-insights"><i class="fa-solid fa-chart-line" aria-hidden="true"></i> {{ 'Ölçüm analizi' | t }}</a>
            <a routerLink="/personality-assessment"><i class="fa-solid fa-compass" aria-hidden="true"></i> {{ 'Kişilik eğilimleri testi' | t }}</a>
            <a routerLink="/prescriptions"><i class="fa-solid fa-prescription-bottle-medical" aria-hidden="true"></i> {{ 'Reçeteler' | t }}</a>
            @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
              <a routerLink="/medication-adherence"><i class="fa-solid fa-pills" aria-hidden="true"></i> {{ 'İlaç kullanım günlüğü' | t }}</a>
            }
            <a routerLink="/reports"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> {{ 'Raporlar' | t }}</a>
            <a routerLink="/notifications"><i class="fa-solid fa-bell" aria-hidden="true"></i> {{ 'Bildirimler' | t }}</a>
            @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Admin') {
              <a routerLink="/symptoms"><i class="fa-solid fa-clipboard-list" aria-hidden="true"></i> {{ 'Belirtilerim' | t }}</a>
            }
            <a routerLink="/privacy"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> {{ 'Kişisel verilerim' | t }}</a>
            <a routerLink="/products"><i class="fa-solid fa-box" aria-hidden="true"></i> {{ 'Ürünler' | t }}</a>
            <a routerLink="/subscriptions"><i class="fa-solid fa-credit-card" aria-hidden="true"></i> {{ 'Aboneliğim' | t }}</a>
          </div>
          @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
            <h3 class="link-heading">{{ 'Klinik yönetim' | t }}</h3>
            <div class="links">
              <a routerLink="/patients"><i class="fa-solid fa-user" aria-hidden="true"></i> {{ 'Hastalarım' | t }}</a>
              <a routerLink="/iot-devices"><i class="fa-solid fa-heart-pulse" aria-hidden="true"></i> {{ 'Cihazlar' | t }}</a>
              <a routerLink="/tenant"><i class="fa-solid fa-building" aria-hidden="true"></i> {{ 'Kurum ve plan' | t }}</a>
              <a routerLink="/dicom"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> {{ 'DICOM kayıtları' | t }}</a>
              <a routerLink="/radiology"><i class="fa-solid fa-file-medical" aria-hidden="true"></i> {{ 'Radyoloji' | t }}</a>
              <a routerLink="/analyses"><i class="fa-solid fa-microscope" aria-hidden="true"></i> {{ 'Analizler' | t }}</a>
              <a routerLink="/care-tasks"><i class="fa-solid fa-list-check" aria-hidden="true"></i> {{ 'Takip görevleri' | t }}</a>
              <a routerLink="/care-conferences"><i class="fa-solid fa-users" aria-hidden="true"></i> {{ 'Bakım toplantıları' | t }}</a>
              <a routerLink="/care-plans"><i class="fa-solid fa-list-check" aria-hidden="true"></i> {{ 'Bakım planları' | t }}</a>
            </div>
          }
        </section>
      }
    </main>
  `
})
export class DashboardComponent implements OnInit {
  summary: DashboardSummary | null = null;
  taskSummary: CareActionItemsSummary | null = null;
  loading = false;
  failed = false;
  taskSummaryLoading = false;
  taskSummaryFailed = false;
  taskSummaryError = '';
  dashboardError = '';

  constructor(
    public readonly auth: AuthService,
    private readonly telecare: TelecareService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService
  ) {}

  ngOnInit(): void {
    if (this.auth.session() && !this.auth.isDemo() && this.auth.session()?.role !== 'Operator') this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.dashboardError = '';
    this.telecare.dashboard().subscribe({
      next: data => { this.summary = data; this.loading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.failed = true;
        this.loading = false;
        this.dashboardError = this.apiError(error, this.language.translate('Özet bilgileri alınamadı.'));
        this.changeDetector.markForCheck();
      }
    });
    this.loadTaskSummary();
  }

  loadTaskSummary(): void {
    this.taskSummaryLoading = true;
    this.taskSummaryFailed = false;
    this.taskSummaryError = '';
    this.telecare.careTasksSummary().subscribe({
      next: summary => { this.taskSummary = summary; this.taskSummaryLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.taskSummary = null;
        this.taskSummaryLoading = false;
        this.taskSummaryFailed = true;
        this.taskSummaryError = this.apiError(error, this.language.translate('Görev dağılımı alınamadı.'));
        this.changeDetector.markForCheck();
      }
    });
  }

  get chartBars(): DashboardBar[] {
    if (!this.summary) return [];
    const values = [
      { label: this.language.translate('Görüşmeler'), value: this.summary.upcomingConsultationCount },
      { label: this.language.translate('Toplantılar'), value: this.summary.upcomingConferenceCount },
      { label: this.language.translate('Açık görevler'), value: this.summary.openActionItemCount },
      { label: this.language.translate('Gecikenler'), value: this.summary.overdueActionItemCount },
      { label: this.language.translate('Acil durumlar'), value: this.summary.activeEmergencyCount }
    ];
    const max = Math.max(1, ...values.map(item => item.value));
    return values.map(item => ({
      ...item,
      height: item.value === 0 ? 0 : Math.max(8, item.value / max * 100)
    }));
  }

  get barChartDescription(): string {
    return this.chartBars.map(item => `${item.label}: ${item.value}`).join(', ');
  }

  get taskSlices(): DashboardTaskSlice[] {
    const colors = ['#167d8d', '#e3a238', '#4b9b68', '#8a6ca8'];
    const labels = ['Açık', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'].map(label => this.language.translate(label));
    const counts = [0, 1, 2, 3].map(status =>
      this.taskSummary?.statusCounts.find(item => item.status === status)?.count ?? 0);
    const total = counts.reduce((sum, count) => sum + count, 0);
    return counts.map((count, status) => ({
      status,
      label: labels[status],
      count,
      percent: total > 0 ? count / total * 100 : 0,
      color: colors[status]
    }));
  }

  get totalTasks(): number {
    return this.taskSlices.reduce((sum, item) => sum + item.count, 0);
  }

  get taskPieBackground(): string {
    if (!this.totalTasks) return 'var(--border)';
    let position = 0;
    const sections = this.taskSlices.filter(item => item.count > 0).map(item => {
      const start = position;
      position += item.percent;
      return `${item.color} ${start}% ${position}%`;
    });
    return `conic-gradient(${sections.join(', ')})`;
  }

  get taskPieDescription(): string {
    return `${this.language.translate('Görev dağılımı:')} ${this.taskSlices.filter(item => item.count > 0)
      .map(item => `${item.label} ${item.count}, ${item.percent.toFixed(0)} ${this.language.translate('yüzde')}`).join('; ')}`;
  }

  taskStatusLabel(status: number): string {
    const label = ['Açık', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'][status] ?? 'Bilinmiyor';
    return this.language.translate(label);
  }

  private apiError(error: unknown, action: string): string {
    if (!(error instanceof HttpErrorResponse)) return `${action}${this.language.translate(' Beklenmeyen bir hata oluştu.')}`;
    if (error.status === 0) return `${action}${this.language.translate(' API sunucusuna ulaşılamıyor. Sunucunun çalıştığını kontrol edin.')}`;
    if (error.status === 401) return this.language.translate('Oturumunuz sona ermiş. Yeniden giriş yapın.');
    if (error.status === 403) return this.language.translate('Bu özet için hesabınızın yetkisi bulunmuyor.');
    return `${action}${this.language.translate(' Sunucu hatası (HTTP {status}).').replace('{status}', String(error.status))}`;
  }
}

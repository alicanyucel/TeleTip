import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Patient, PatientHealthTimeline, PatientTimelineEvent, Page, Symptom } from '../../models/telecare.model';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchPipe } from '../../pipe/search.pipe';
import { CarePlan, CarePlanService } from '../../services/care-plan.service';
import { AuthService } from '../../services/auth.service';
import { MeasurementInsightsService, MeasurementRange, MeasurementSummaryRow } from '../../services/measurement-insights.service';
import { TelecareService } from '../../services/telecare.service';
import { environment } from '../../environments/environment';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { PatientHealthToolsComponent } from '../patient-health-tools/patient-health-tools.component';

@Component({
  selector: 'app-patient-detail',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, PatientHealthToolsComponent],
  styleUrl: './patient-detail.component.css',
  template: `
    <main class="patient-detail">
      <a class="back-link" routerLink="/patients">← Hasta listesine dön</a>
      @if (patientLoading) { <p class="loading-state" role="status">Hasta profili yükleniyor…</p> }
      @if (patientFailed) {
        <section class="patient-error" role="alert">
          <p>{{ patientError }}</p>
          @if (loginRequired) {
            <a class="profile-action primary" routerLink="/login">Giriş yap</a>
          } @else if (patientRetryable) {
            <button type="button" (click)="loadPatient()">Tekrar dene</button>
          }
        </section>
      }
      @if (patient; as profile) {
        <header class="patient-header">
          <div class="patient-avatar" aria-hidden="true">{{ profile.firstName.charAt(0) }}{{ profile.lastName.charAt(0) }}</div>
          <div class="patient-heading">
            <p class="eyebrow">HASTA PROFİLİ</p>
            <h1>{{ profile.firstName }} {{ profile.lastName }}</h1>
            <div class="patient-meta">
              <span>Doğum tarihi: {{ profile.dateOfBirth | date:'dd.MM.yyyy' }}</span>
              <span>{{ profile.phoneNumber || 'Telefon bilgisi eklenmemiş' }}</span>
            </div>
          </div>
          @if (isOwnProfile) {
            <a class="profile-action" routerLink="/symptoms">Belirti günlüğüm</a>
          }
        </header>

        <section class="range-card" aria-labelledby="range-title">
          <div>
            <h2 id="range-title">Sağlık kayıtları</h2>
            <p class="muted">Özetler ve zaman çizelgesi en fazla 90 günlük aralığı kapsar.</p>
          </div>
          <div class="range-fields">
            <label>Başlangıç<input type="datetime-local" [(ngModel)]="from" [disabled]="anyLoading"></label>
            <label>Bitiş<input type="datetime-local" [(ngModel)]="to" [disabled]="anyLoading"></label>
            <button type="button" (click)="applyRange()" [disabled]="anyLoading">Aralığı uygula</button>
          </div>
          @if (rangeError) { <p class="range-error" role="alert">{{ rangeError }}</p> }
        </section>

        <nav class="patient-nav" aria-label="Hasta profili bölümleri">
          <a href="#patient-summary">Özet</a><a href="#patient-timeline">Zaman çizelgesi</a>
          <a href="#patient-symptoms">Belirtiler</a><a href="#patient-measurements">Ölçümler</a><a href="#patient-tools">Ek analizler</a><a href="#patient-care-plans">Bakım planları</a>
        </nav>

        <section id="patient-summary" class="patient-section">
          <div class="section-title"><div><p class="eyebrow">GENEL BAKIŞ</p><h2>Sağlık özeti</h2></div></div>
          <div class="summary-grid">
            <article class="summary-card">
              <span>Belirti kaydı</span>
              @if (summaryLoading) { <strong class="summary-loading">Yükleniyor…</strong> }
              @else if (symptomSummary) {
                <strong>{{ symptomSummary.count }}</strong>
                <small>Ortalama şiddet: {{ symptomSummary.averageSeverity === null ? '—' : (symptomSummary.averageSeverity | number:'1.1-1') + '/10' }}</small>
              } @else {
                <strong>—</strong>
                <small>{{ symptomSummaryFailed ? symptomSummaryError : 'Henüz kayıt yok' }}</small>
                @if (symptomSummaryFailed) { <button type="button" (click)="loadSummary()">Özeti yeniden yükle</button> }
              }
            </article>
            <article class="summary-card">
              <span>Ölçüm türü</span>
              @if (measurementsLoading) { <strong class="summary-loading">Yükleniyor…</strong> }
              @else { <strong>{{ measurementRows.length }}</strong><small>{{ measurementError || (measurementRows.length ? 'Seçilen tarih aralığında' : 'Ölçüm özeti yok') }}</small> }
            </article>
            <article class="summary-card">
              <span>Bakım planı</span>
              @if (plansLoading) { <strong class="summary-loading">Yükleniyor…</strong> }
              @else { <strong>{{ planTotal }}</strong><small>{{ plansFailed ? 'Liste alınamadı' : 'Toplam plan' }}</small> }
            </article>
          </div>
        </section>

        <section id="patient-timeline" class="patient-section">
          <div class="section-title">
            <div><p class="eyebrow">KAYIT GEÇMİŞİ</p><h2>Sağlık zaman çizelgesi</h2><p class="muted">Farklı kayıt türleri tarihe göre bir arada gösterilir.</p></div>
          </div>
          @if (timelineFailed) { <p role="alert">{{ timelineError }} <button type="button" (click)="loadTimeline()">Tekrar dene</button></p> }
          @if (timeline?.disclaimer) { <p class="clinical-disclaimer">{{ timeline?.disclaimer }}</p> }
          <app-search-box label="Zaman çizelgesinde ara" [(query)]="timelineQuery" [pageOnly]="true"
            [count]="(timelineItems | search:timelineQuery:['summary', 'sourceType']).length" />
          @if (timelineLoading) { <p class="loading-state" role="status">Zaman çizelgesi yükleniyor…</p> }
          @if (!timelineLoading && !timelineFailed && timelineItems.length === 0) { <p class="empty-state">Bu tarih aralığında kayıt bulunamadı.</p> }
          <div class="timeline-grid">
            @for (event of (timelineItems | search:timelineQuery:['summary', 'sourceType']); track event.sourceType + event.sourceId) {
              <article class="timeline-item">
                <span class="timeline-marker" aria-hidden="true"></span>
                <div class="timeline-content">
                  <div class="timeline-heading"><strong>{{ eventLabel(event.sourceType) }}</strong><time>{{ event.occurredAtUtc | date:'dd.MM.yyyy HH:mm' }}</time></div>
                  @if (event.relatedConsultationId) {
                    <a [routerLink]="['/consultations', event.relatedConsultationId]">{{ event.summary }}</a>
                  } @else { <p>{{ event.summary }}</p> }
                </div>
              </article>
            }
          </div>
          @if (timeline?.sourceLimitReached) { <p class="range-error">Kaynak kayıt sınırına ulaşıldı; zaman çizelgesi tüm kayıtları içermeyebilir.</p> }
          @if (timeline && timeline.totalCount > timelinePageSize) {
            <nav class="pagination" aria-label="Zaman çizelgesi sayfaları">
              <button type="button" (click)="changeTimelinePage(timelinePage - 1)" [disabled]="timelineLoading || timelinePage <= 1">Önceki</button>
              <span>Sayfa {{ timelinePage }} / {{ timelinePageCount }} · {{ timeline.totalCount }} kayıt</span>
              <button type="button" (click)="changeTimelinePage(timelinePage + 1)" [disabled]="timelineLoading || timelinePage >= timelinePageCount">Sonraki</button>
            </nav>
          }
        </section>

        <section id="patient-symptoms" class="patient-section">
          <div class="section-title section-title-with-search">
            <div><p class="eyebrow">BELİRTİ GÜNLÜĞÜ</p><h2>Belirti kayıtları</h2></div>
            <app-search-box class="section-search" label="Belirtilerde ara" [(query)]="symptomQuery" [pageOnly]="true"
              [count]="(symptoms | search:symptomQuery:['symptom', 'notes']).length" />
          </div>
          @if (symptomsFailed) { <p role="alert">{{ symptomsError }} <button type="button" (click)="loadSymptoms()">Tekrar dene</button></p> }
          @if (symptomSummary?.disclaimer) { <p class="clinical-disclaimer">{{ symptomSummary?.disclaimer }}</p> }
          @if (symptomsLoading) { <p class="loading-state" role="status">Belirti kayıtları yükleniyor…</p> }
          @if (!symptomsLoading && !symptomsFailed && symptoms.length === 0) { <p class="empty-state">Bu tarih aralığında belirti kaydı yok.</p> }
          @for (item of (symptoms | search:symptomQuery:['symptom', 'notes']); track item.id) {
            <article class="record-card">
              <div class="record-heading"><strong>{{ item.symptom }}</strong><span class="severity">Şiddet {{ item.severity }}/10</span></div>
              @if (item.notes) { <p>{{ item.notes }}</p> }
              <time>{{ item.reportedAtUtc | date:'dd.MM.yyyy HH:mm' }}</time>
            </article>
          }
          @if (symptomTotal > symptomPageSize) {
            <nav class="pagination" aria-label="Belirti sayfaları">
              <button type="button" (click)="changeSymptomPage(symptomPage - 1)" [disabled]="symptomsLoading || symptomPage <= 1">Önceki</button>
              <span>Sayfa {{ symptomPage }} / {{ symptomPageCount }} · {{ symptomTotal }} kayıt</span>
              <button type="button" (click)="changeSymptomPage(symptomPage + 1)" [disabled]="symptomsLoading || symptomPage >= symptomPageCount">Sonraki</button>
            </nav>
          }
        </section>

        <section id="patient-measurements" class="patient-section">
          @let filteredMeasurements = (measurementRows | search:measurementQuery:['type', 'unit']);
          <div class="section-title section-title-with-search">
            <div><p class="eyebrow">SAĞLIK ÖLÇÜMLERİ</p><h2>Ölçüm özeti</h2><p class="muted">Gösterilen değerler kayıtların betimleyici özetidir.</p></div>
            <app-search-box class="section-search" label="Ölçüm türlerinde ara" [(query)]="measurementQuery" [(page)]="measurementPage"
              [count]="filteredMeasurements.length" />
          </div>
          @if (measurementError) { <p role="alert">{{ measurementError }} <button type="button" (click)="loadMeasurements()">Tekrar dene</button></p> }
          @if (measurementsLoading) { <p class="loading-state" role="status">Ölçüm özeti yükleniyor…</p> }
          @for (row of (filteredMeasurements | paginate:measurementPage); track row.type + row.unit) {
            <article class="record-card measurement-card">
              <div class="record-heading"><strong>{{ measurementLabel(row.type) }}</strong><span>{{ row.count }} ölçüm</span></div>
              <p>Ortalama {{ row.average | number:'1.0-2' }} {{ row.unit }} · Aralık {{ row.minimum }}–{{ row.maximum }} {{ row.unit }}</p>
              <time>Son kayıt: {{ row.lastAtUtc | date:'dd.MM.yyyy HH:mm' }}</time>
            </article>
          }
          @if (!measurementsLoading && !measurementError && measurementRows.length === 0) { <p class="empty-state">Bu tarih aralığında ölçüm özeti yok.</p> }
          @if (filteredMeasurements.length > 0) {
            <nav class="pagination" aria-label="Ölçüm özeti sayfaları">
              <button type="button" (click)="measurementPage = measurementCurrentPage(filteredMeasurements.length) - 1" [disabled]="measurementCurrentPage(filteredMeasurements.length) <= 1">Önceki</button>
              <span>Sayfa {{ measurementCurrentPage(filteredMeasurements.length) }} / {{ measurementPageCount(filteredMeasurements.length) }} · {{ filteredMeasurements.length }} kayıt</span>
              <button type="button" (click)="measurementPage = measurementCurrentPage(filteredMeasurements.length) + 1" [disabled]="measurementCurrentPage(filteredMeasurements.length) >= measurementPageCount(filteredMeasurements.length)">Sonraki</button>
            </nav>
          }
        </section>

        <section id="patient-tools" class="patient-section">
          <app-patient-health-tools [patientId]="profile.id" />
        </section>

        <section id="patient-care-plans" class="patient-section">
          <div class="section-title section-title-with-search">
            <div><p class="eyebrow">BAKIM VE TAKİP</p><h2>Bakım planları</h2></div>
            <app-search-box class="section-search" label="Planlarda ara" [(query)]="planQuery" [pageOnly]="true"
              [count]="(plans | search:planQuery:['title', 'summary']).length" />
          </div>
          @if (plansFailed) { <p role="alert">{{ plansError }} <button type="button" (click)="loadPlans()">Tekrar dene</button></p> }
          @if (plansLoading) { <p class="loading-state" role="status">Bakım planları yükleniyor…</p> }
          @for (plan of (plans | search:planQuery:['title', 'summary']); track plan.id) {
            <article class="record-card">
              <div class="record-heading"><strong>{{ plan.title }}</strong><span class="plan-status">{{ planStatus(plan.status) }}</span></div>
              @if (plan.summary) { <p>{{ plan.summary }}</p> }
              <span>Başlangıç: {{ plan.startsAtUtc | date:'dd.MM.yyyy' }}</span>
              @if (plan.targetReviewAtUtc) { <span>Hedef değerlendirme: {{ plan.targetReviewAtUtc | date:'dd.MM.yyyy' }}</span> }
            </article>
          }
          @if (!plansLoading && !plansFailed && plans.length === 0) { <p class="empty-state">Henüz bakım planı bulunmuyor.</p> }
          @if (planTotal > planPageSize) {
            <nav class="pagination" aria-label="Bakım planı sayfaları">
              <button type="button" (click)="changePlanPage(planPage - 1)" [disabled]="plansLoading || planPage <= 1">Önceki</button>
              <span>Sayfa {{ planPage }} / {{ planPageCount }} · {{ planTotal }} plan</span>
              <button type="button" (click)="changePlanPage(planPage + 1)" [disabled]="plansLoading || planPage >= planPageCount">Sonraki</button>
            </nav>
          }
        </section>
      }
    </main>
  `
})
export class PatientDetailComponent implements OnInit {
  readonly patientId: string;
  patient: Patient | null = null;
  patientLoading = false;
  patientFailed = false;
  patientError = '';
  patientRetryable = false;
  loginRequired = false;
  isOwnProfile = false;

  from = this.localDate(new Date(Date.now() - 30 * 86400000));
  to = this.localDate(new Date());
  private range: MeasurementRange | null = null;
  rangeError = '';

  symptomSummary: { count: number; averageSeverity: number | null; mostFrequentSymptoms: { symptom: string; count: number }[]; disclaimer: string } | null = null;
  summaryLoading = false;
  symptomSummaryFailed = false;
  symptomSummaryError = '';
  symptoms: Symptom[] = [];
  symptomQuery = '';
  symptomPage = 1;
  symptomPageSize = 10;
  symptomTotal = 0;
  symptomsLoading = false;
  symptomsFailed = false;
  symptomsError = '';

  timeline: PatientHealthTimeline | null = null;
  timelineItems: PatientTimelineEvent[] = [];
  timelineQuery = '';
  timelinePage = 1;
  timelinePageSize = 3;
  timelineLoading = false;
  timelineFailed = false;
  timelineError = '';

  measurementRows: MeasurementSummaryRow[] = [];
  measurementQuery = '';
  measurementPage = 1;
  measurementsLoading = false;
  measurementError = '';

  plans: CarePlan[] = [];
  planQuery = '';
  planPage = 1;
  planPageSize = 10;
  planTotal = 0;
  plansLoading = false;
  plansFailed = false;
  plansError = '';

  constructor(
    route: ActivatedRoute,
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly measurementsApi: MeasurementInsightsService,
    private readonly carePlansApi: CarePlanService,
    private readonly changeDetector: ChangeDetectorRef,
  ) { this.patientId = route.snapshot.paramMap.get('id') ?? ''; }

  get anyLoading(): boolean {
    return this.patientLoading || this.summaryLoading || this.symptomsLoading || this.timelineLoading || this.measurementsLoading || this.plansLoading;
  }
  get symptomPageCount(): number { return Math.max(1, Math.ceil(this.symptomTotal / this.symptomPageSize)); }
  get timelinePageCount(): number { return Math.max(1, Math.ceil((this.timeline?.totalCount ?? 0) / this.timelinePageSize)); }
  get planPageCount(): number { return Math.max(1, Math.ceil(this.planTotal / this.planPageSize)); }
  measurementPageCount(count: number): number { return Math.max(1, Math.ceil(count / 10)); }
  measurementCurrentPage(count: number): number { return Math.max(1, Math.min(this.measurementPage, this.measurementPageCount(count))); }

  ngOnInit(): void { this.loadPatient(); }

  loadPatient(): void {
    const session = this.auth.session();
    this.loginRequired = false;
    this.patientRetryable = false;
    if (!this.patientId) {
      this.patientFailed = true;
      this.patientError = 'Hasta profili bulunamadı. Hasta listesine dönüp tekrar deneyin.';
      return;
    }
    if (!session) {
      this.patientFailed = true;
      this.loginRequired = true;
      this.patientError = 'Hasta profilini görüntülemek için önce oturum açın.';
      this.changeDetector.markForCheck();
      return;
    }
    if (!['Patient', 'Doctor', 'Admin'].includes(session.role) ||
        (session.role === 'Patient' && session.userId !== this.patientId)) {
      this.patientFailed = true;
      this.patientError = 'Bu hasta profiline erişim yetkiniz yok.';
      this.changeDetector.markForCheck();
      return;
    }
    this.isOwnProfile = session.role === 'Patient';
    this.patientLoading = true;
    this.patientFailed = false;
    this.patientError = '';
    this.api.patient(this.patientId).subscribe({
      next: patient => {
        this.patient = patient;
        this.patientLoading = false;
        this.range = this.validRange(this.from, this.to);
        if (this.range) this.loadSections();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.patientLoading = false;
        this.patientFailed = true;
        this.loginRequired = error instanceof HttpErrorResponse && error.status === 401;
        this.patientRetryable = this.isRetryable(error);
        this.patientError = this.apiErrorMessage(error, 'Hasta profili');
        this.changeDetector.markForCheck();
      }
    });
  }

  applyRange(): void {
    this.rangeError = '';
    const range = this.validRange(this.from, this.to);
    if (!range) return;
    this.range = range;
    this.timelinePage = 1;
    this.symptomPage = 1;
    this.timelineQuery = '';
    this.symptomQuery = '';
    this.measurementQuery = '';
    this.measurementPage = 1;
    this.loadSections();
  }

  loadSections(): void {
    this.loadSummary();
    this.loadSymptoms();
    this.loadTimeline();
    this.loadMeasurements();
    this.loadPlans();
  }

  loadSummary(): void {
    if (!this.range) return;
    this.summaryLoading = true;
    this.symptomSummaryFailed = false;
    this.symptomSummaryError = '';
    this.api.patientSymptomSummary(this.patientId, this.range.fromUtc, this.range.toUtc).subscribe({
      next: value => { this.symptomSummary = value; this.summaryLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.symptomSummary = null;
        this.symptomSummaryFailed = true;
        this.symptomSummaryError = this.apiErrorMessage(error, 'Belirti özeti');
        this.summaryLoading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  loadSymptoms(): void {
    if (!this.range) return;
    this.symptomsLoading = true;
    this.symptomsFailed = false;
    this.symptomsError = '';
    this.api.symptoms(this.patientId, this.range.fromUtc, this.range.toUtc, this.symptomPage, this.symptomPageSize).subscribe({
      next: result => {
        this.symptoms = result.items;
        this.symptomPage = result.page;
        this.symptomPageSize = result.pageSize;
        this.symptomTotal = result.totalCount;
        this.symptomsLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.symptoms = [];
        this.symptomsFailed = true;
        this.symptomsError = this.apiErrorMessage(error, 'Belirti kayıtları');
        this.symptomsLoading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  loadTimeline(): void {
    if (!this.range) return;
    this.timelineLoading = true;
    this.timelineFailed = false;
    this.timelineError = '';
    this.api.patientHealthTimeline(this.patientId, this.range.fromUtc, this.range.toUtc, this.timelinePage, this.timelinePageSize).subscribe({
      next: result => {
        this.timeline = result;
        this.timelineItems = result.events.map(event => ({
          ...event,
          summary: this.timelineSummary(event)
        }));
        this.timelinePage = result.page;
        this.timelinePageSize = result.pageSize;
        this.timelineLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.timeline = null;
        this.timelineItems = [];
        this.timelineFailed = true;
        this.timelineError = this.apiErrorMessage(error, 'Sağlık zaman çizelgesi');
        this.timelineLoading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  loadMeasurements(): void {
    if (!this.range) return;
    this.measurementsLoading = true;
    this.measurementError = '';
    this.measurementsApi.summary(this.patientId, this.range).subscribe({
      next: result => { this.measurementRows = result.types; this.measurementsLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.measurementRows = [];
        this.measurementError = this.apiErrorMessage(error, 'Ölçüm özeti');
        this.measurementsLoading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  loadPlans(): void {
    this.plansLoading = true;
    this.plansFailed = false;
    this.plansError = '';
    this.carePlansApi.list(this.patientId, 'all', this.planPage, this.planPageSize).subscribe({
      next: result => {
        this.plans = result.items;
        this.planPage = result.page;
        this.planPageSize = result.pageSize;
        this.planTotal = result.totalCount;
        this.plansLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.plans = [];
        this.plansFailed = true;
        this.plansError = this.apiErrorMessage(error, 'Bakım planları');
        this.plansLoading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  changeTimelinePage(page: number): void {
    if (this.timelineLoading || page < 1 || page > this.timelinePageCount || page === this.timelinePage) return;
    this.timelinePage = page;
    this.timelineQuery = '';
    this.loadTimeline();
  }
  changeSymptomPage(page: number): void {
    if (this.symptomsLoading || page < 1 || page > this.symptomPageCount || page === this.symptomPage) return;
    this.symptomPage = page;
    this.symptomQuery = '';
    this.loadSymptoms();
  }
  changePlanPage(page: number): void {
    if (this.plansLoading || page < 1 || page > this.planPageCount || page === this.planPage) return;
    this.planPage = page;
    this.planQuery = '';
    this.loadPlans();
  }

  eventLabel(type: string): string {
    const labels: Record<string, string> = {
      Measurement: 'Ölçüm', Prescription: 'Reçete', MedicalReport: 'Sağlık raporu',
      Consultation: 'Görüşme', AiAnalysis: 'Analiz', EmergencyIncident: 'Acil durum kaydı',
      PatientSymptom: 'Belirti', CarePlan: 'Bakım planı', MedicationDose: 'İlaç takibi'
    };
    return labels[type] ?? 'Sağlık kaydı';
  }
  private timelineSummary(event: PatientTimelineEvent): string {
    if (event.sourceType !== 'EmergencyIncident') return event.summary;
    const statuses: Record<string, string> = {
      Requested: 'Bekliyor', OperatorAssigned: 'Operatör üstlendi', Dispatched: 'Ambulans atandı',
      Arrived: 'Varış kaydedildi', Completed: 'Tamamlandı', Cancelled: 'İptal edildi'
    };
    return Object.prototype.hasOwnProperty.call(statuses, event.summary) ? statuses[event.summary] : event.summary;
  }
  measurementLabel(type: number): string {
    return ['Nabız', 'Tansiyon', 'Kan şekeri', 'Oksijen satürasyonu', 'Vücut sıcaklığı', 'Adım'][type] ?? `Ölçüm türü ${type}`;
  }
  planStatus(status: number): string { return ['Taslak', 'Etkin', 'Duraklatıldı', 'Tamamlandı', 'İptal edildi'][status] ?? 'Bilinmeyen durum'; }

  private apiErrorMessage(error: unknown, section: string): string {
    if (!(error instanceof HttpErrorResponse)) return `${section} yüklenemedi.`;
    if (error.status === 0) return `API sunucusuna ulaşılamıyor (${environment.apiUrl}). API'nin çalıştığını kontrol edin.`;
    if (error.status === 401) return 'Oturum doğrulanamadı. Yeniden giriş yapın.';
    if (error.status === 403) return `${section} için görüntüleme yetkiniz yok.`;
    if (error.status === 404) return `${section} bulunamadı.`;
    if (error.status >= 500) return `${section} servisi hata verdi (HTTP ${error.status}). Daha sonra tekrar deneyin.`;
    return `${section} yüklenemedi (HTTP ${error.status}).`;
  }

  private isRetryable(error: unknown): boolean {
    return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
  }

  private validRange(fromValue: string, toValue: string): MeasurementRange | null {
    const from = new Date(fromValue);
    const to = new Date(toValue);
    if (!fromValue || !toValue || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) ||
        to.getTime() <= from.getTime() || to.getTime() - from.getTime() > 90 * 86400000) {
      this.rangeError = 'Tarih aralığı geçerli olmalı ve 90 günü aşmamalıdır.';
      return null;
    }
    this.rangeError = '';
    return { fromUtc: from.toISOString(), toUtc: to.toISOString() };
  }
  private localDate(date: Date): string { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
}

import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { Symptom, SymptomRequest } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { RoutineReviewRequest, RoutineReviewResponse, SymptomCalendarDay, SymptomConsultationBrief, SymptomCounts, SymptomEpisodeProfile, SymptomFrequency, SymptomFrequencyDetail, SymptomInsightsService, SymptomMonthlyTrend } from '../../services/symptom-insights.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-symptoms',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchPipe, SearchBoxComponent],
  styles: [`
    .symptoms-page { display:grid; gap:1.15rem; max-width:1100px; margin:0 auto; }
    .symptoms-page .back-link { width:fit-content; text-decoration:none; font-weight:650; }
    .page-header { display:grid; gap:.45rem; }
    .page-header h1, .page-header p { margin:0; }
    .eyebrow { color:var(--accent); font-size:.75rem; font-weight:750; letter-spacing:.09em; }
    .symptoms-page .form-card { max-width:none; margin:0; border-radius:14px; box-shadow:var(--card-shadow); }
    .section-heading { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:.75rem; }
    .section-heading h2, .section-heading p { margin-top:0; }
    .section-heading p { color:var(--muted); }
    .stats .card { min-height:6rem; align-content:center; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap:.9rem; }
    .symptom-entry { display:grid; gap:.65rem; margin:.75rem 0; padding:1rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .symptom-entry time { color:var(--muted); }
    .symptom-entry form { margin-top:.75rem; padding-top:.85rem; border-top:1px solid var(--border); }
    .empty-state { padding:1rem; border:1px dashed var(--border); border-radius:10px; color:var(--muted); text-align:center; }
    .page-controls { justify-content:space-between; padding:.75rem; border:1px solid var(--border); border-radius:10px; background:var(--surface); }
    .details-summary { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.75rem; cursor:pointer; font-weight:700; }
    .details-summary span:first-child { display:grid; gap:.25rem; }
    .details-summary small { color:var(--muted); font-weight:400; }
    @media (max-width:600px) {
      .symptoms-page .toolbar button { flex:1 1 100%; justify-content:center; }
      .symptoms-page .page-controls button { flex:1; }
    }
  `],
  template: `
    <main class="symptoms-page">
    <a class="back-link" routerLink="/dashboard">← Genel bakış</a>
    <header class="page-header">
      <span class="eyebrow">SAĞLIK GÜNLÜĞÜ</span>
      <h1>Belirti kayıtlarım</h1>
      <p>Belirtilerinizi kaydedin, geçmişinizi gözden geçirin ve doktor görüşmesine hazırlanın.</p>
    </header>
    @if (auth.session()?.role === 'Patient') {
    <p class="notice">Bu kayıtlar tanı veya acil durum değerlendirmesi değildir. Acil durumlarda yerel acil yardım hattını arayın.</p>
    <section class="form-card">
      <div class="section-heading">
        <div><h2>Belirti özetleri ve araçlar</h2><p>Son 30 günün özetleri, günlük görünüm ve paylaşılabilir kayıtlar.</p></div>
        <button type="button" (click)="toggleAnalytics()" [attr.aria-expanded]="analyticsOpen" [disabled]="analyticsLoading">
          {{ analyticsOpen ? 'Özetleri gizle' : 'Özetleri göster' }}
        </button>
      </div>
      @if (analyticsOpen) {
        @if (analyticsLoading) { <p role="status">Belirti özetleri hazırlanıyor…</p> }
        @if (analyticsError) { <p role="alert">{{ analyticsError }} <button type="button" (click)="loadAnalytics()">Tekrar dene</button></p> }
        @if (counts; as summary) {
          <div class="stats">
            <div class="card"><strong>{{ summary.totalCount }}</strong><span>Belirti kaydı</span></div>
            <div class="card"><strong>{{ summary.activeDays }}</strong><span>Kayıt girilen gün</span></div>
            <div class="card"><strong>{{ summary.averageSeverity === null ? '—' : (summary.averageSeverity | number:'1.1-1') }}</strong><span>Ortalama şiddet / 10</span></div>
          </div>
        }
        <p class="notice">Bu sayılar yalnızca kaydedilmiş belirtileri özetler; tanı veya acil triyaj değildir.</p>
        <div class="toolbar">
          <button type="button" (click)="loadListOrder('latest')" [disabled]="loading">En yeni kayıtlar</button>
          <button type="button" (click)="loadListOrder('oldest')" [disabled]="loading">En eski kayıtlar</button>
          <button type="button" (click)="loadHighSeverity()" [disabled]="loading">Şiddeti yüksek kayıtlar</button>
          <button type="button" (click)="exportCsv()" [disabled]="exportLoading">{{ exportLoading ? 'Dışa aktarılıyor…' : 'Son 30 günü CSV indir' }}</button>
        </div>
        @if (exportError) { <p role="alert">{{ exportError }}</p> }
        @if (highSeverityDisclaimer) { <p class="notice">{{ highSeverityDisclaimer }}</p> }
        <div class="grid">
          <section class="card">
            <h3>Sık kaydedilen belirtiler</h3>
            <label>Belirti adını ara
              <input name="filterSymptom" [(ngModel)]="filterSymptomName" maxlength="120">
            </label>
            <button type="button" (click)="loadByName()" [disabled]="!filterSymptomName.trim() || loading">Bu belirtiyi filtrele</button>
            @if (!topSymptoms.length) { <p>Bu dönemde öne çıkan belirti yok.</p> }
            @for (item of topSymptoms; track item.symptom) {
              <p><button type="button" (click)="loadFrequency(item.symptom)">{{ item.symptom }}</button> · {{ item.count }} kayıt</p>
            }
            @if (frequency; as detail) {
              <p>{{ detail.symptom }} · {{ detail.count }} kayıt · {{ detail.activeDays }} gün
                · Ortalama şiddet {{ detail.averageSeverity === null ? '—' : (detail.averageSeverity | number:'1.1-1') }}
                @if (detail.lastReportedAtUtc) { · Son kayıt {{ detail.lastReportedAtUtc | date:'dd.MM.yyyy' }} }
              </p>
            }
          </section>
          <section class="card">
            <h3>Şiddet dağılımı</h3>
            @for (item of severityDistribution; track item.severity) {
              <p><button type="button" (click)="loadSeverity(item.severity)">{{ item.severity }}/10 şiddet</button> · {{ item.count }} kayıt</p>
            }
          </section>
          <section class="card">
            <h3>Takvim</h3>
            @for (day of calendar; track day.dateUtc) {
              <p>{{ day.dateUtc | date:'dd.MM.yyyy' }} · {{ day.count }} kayıt · ort. {{ day.averageSeverity | number:'1.1-1' }}/10 · en yüksek {{ day.maximumSeverity }}/10</p>
            }
          </section>
          <section class="card">
            <h3>Aylık eğilim</h3>
            @if (monthlyDisclaimer) { <p>{{ monthlyDisclaimer }}</p> }
            @for (month of monthlyTrends; track month.year + '-' + month.month) {
              <p>{{ month.year }} / {{ month.month }} · {{ month.count }} kayıt · ort. {{ month.averageSeverity | number:'1.1-1' }}/10 · en yüksek {{ month.maximumSeverity }}/10</p>
            }
          </section>
        </div>
      }
    </section>

    <details class="form-card">
      <summary class="details-summary"><span>Görüşme hazırlığı<small>Belirti kayıtlarını yakın zamanlı ölçüm ve doz kayıtlarıyla birlikte görün.</small></span><span>Aç / kapat</span></summary>
      <p class="notice">Bu özet, belirtilere yakın zamanlı doz kayıtlarını ve ölçümleri bir araya getirir. Zaman yakınlığı nedensellik göstermez; bu bir tanı veya tedavi önerisi değildir.</p>
      <button type="button" (click)="loadConsultationBrief()" [disabled]="briefLoading">
        {{ briefLoading ? 'Özet hazırlanıyor…' : (brief ? 'Görüşme özetini yenile' : 'Görüşme özetini göster') }}
      </button>
      @if (briefError) { <p role="alert">{{ briefError }}</p> }
      @if (brief; as context) {
        <p>{{ context.disclaimer }}</p>
        @if (context.medicationEventsTruncated || context.measurementsTruncated) { <p>İlişkili kayıt sayısı sunucu sınırına ulaştı; özet kısmi olabilir.</p> }
        @for (item of context.items; track item.symptomEntryId) {
          <article class="card">
            <strong>{{ item.symptom }} · şiddet {{ item.severity }}/10</strong>
            <time>{{ item.reportedAtUtc | date:'dd.MM.yyyy HH:mm' }}</time>
            @if (item.nearestPriorMedicationEvent; as medication) {
              <p>Öncesinde kaydedilen ilaç olayı: {{ medication.medicationName }} · {{ medication.status }} · {{ medication.recordedAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
            } @else { <p>Belirtilen zaman aralığında önceki ilaç olayı bulunamadı.</p> }
            @for (measurement of item.nearbyMeasurements; track measurement.measuredAtUtc) {
              <p>Yakın ölçüm: {{ measurement.type }} · {{ measurement.value }} {{ measurement.unit }} · {{ measurement.measuredAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
            }
          </article>
        }
      }
    </details>

    <details class="form-card">
      <summary class="details-summary"><span>Beslenme ve uyku düzeni özeti<small>İsteğe bağlı AI özeti; tanı veya tedavi önerisi değildir.</small></span><span>Aç / kapat</span></summary>
      <p class="notice">İsteğe bağlı AI özeti yalnızca sizin girdiğiniz rutin bilgilerini inceler. Sonuç tanı veya kişiye özel diyet/tedavi önerisi değildir. Sağlık verilerinizin AI destekli işlenmesini kabul etmeniz gerekir.</p>
      <form #routineForm="ngForm" (ngSubmit)="routineForm.valid && reviewRoutine()">
        <label>Kaç günlük rutini anlatıyor? (1–14)
          <input type="number" name="routineDays" [(ngModel)]="routineDays" min="1" max="14" step="1" required>
        </label>
        <label>Öğün adı (isteğe bağlı)
          <input name="mealName" [(ngModel)]="mealName" maxlength="60" placeholder="Örn. kahvaltı">
        </label>
        <label>Öğün saati<input type="time" name="mealTime" [(ngModel)]="mealTime"></label>
        <label>Öğün açıklaması<textarea name="mealDescription" [(ngModel)]="mealDescription" maxlength="500" rows="2"></textarea></label>
        <div class="grid">
          <label>Genellikle yattığınız saat<input type="time" name="bedtime" [(ngModel)]="bedtime"></label>
          <label>Genellikle uyandığınız saat<input type="time" name="wakeTime" [(ngModel)]="wakeTime"></label>
          <label>Uyku süresi (saat)<input type="number" name="sleepHours" [(ngModel)]="sleepHours" min="0" max="24" step="0.5"></label>
          <label>Uyku kalitesi (1–5)<input type="number" name="sleepQuality" [(ngModel)]="sleepQuality" min="1" max="5" step="1"></label>
          <label>Gece uyanma sayısı<input type="number" name="nightAwakenings" [(ngModel)]="nightAwakenings" min="0" max="50" step="1"></label>
        </div>
        <label>Rutin notu (isteğe bağlı)<textarea name="routineNotes" [(ngModel)]="routineNotes" maxlength="1000" rows="3"></textarea></label>
        <label><input type="checkbox" name="routineConsent" [(ngModel)]="routineConsent" required>
          Bu bilgilerin AI destekli, tanı koymayan bir özet için işlenmesini kabul ediyorum.</label>
        <button type="submit" [disabled]="routineForm.invalid || routineLoading">
          {{ routineLoading ? 'Özet oluşturuluyor…' : 'Rutin özeti oluştur' }}
        </button>
      </form>
      @if (routineError) { <p role="alert">{{ routineError }}</p> }
      @if (routineResult; as result) {
        <article class="card"><h3>Rutin özeti</h3><p>{{ result.analysis.summary }}</p>
          <small>Oluşturulma: {{ result.analysis.analyzedAtUtc | date:'dd.MM.yyyy HH:mm' }}</small>
          <p>{{ result.disclaimer }}</p>
        </article>
      }
    </details>

    <section class="form-card">
      <div class="section-heading"><div><h2>{{ editingId ? 'Belirti kaydını düzenle' : 'Yeni belirti kaydı' }}</h2><p>Şiddeti 1 ile 10 arasında değerlendirin; not eklemek isteğe bağlıdır.</p></div></div>
      <form #form="ngForm" (ngSubmit)="form.valid && save()">
        <label>Belirti<input name="symptom" [(ngModel)]="symptom" required maxlength="120"></label>
        <label>Şiddet (1–10)<input type="number" name="severity" [(ngModel)]="severity" required min="1" max="10" step="1"></label>
        <label>Not<textarea name="notes" [(ngModel)]="notes" maxlength="2000" rows="3"></textarea></label>
        <label>Bildirim zamanı<input type="datetime-local" name="reportedAt" [(ngModel)]="reportedAt" required></label>
        <div class="toolbar">
          <button type="submit" class="primary" [disabled]="form.invalid || saving">Kaydet</button>
          <button *ngIf="editingId" type="button" (click)="reset()">Vazgeç</button>
        </div>
      </form>
    </section>
    <section class="form-card">
    <div class="section-heading"><div><h2>Belirti geçmişi</h2><p>Son 30 gündeki kayıtlar. Arama yalnızca bu sayfada yüklü kayıtları filtreler.</p></div></div>
    <app-search-box [(query)]="query" [pageOnly]="true" [count]="(items | search:query:['symptom', 'notes']).length" />
    <p *ngIf="loading">Belirtiler yükleniyor…</p>
    <p *ngIf="failed" role="alert">{{ loadError }} <button type="button" (click)="load()">Tekrar dene</button></p>
    <p *ngIf="!loading && !failed && items.length === 0" class="empty-state">Henüz belirti kaydı yok. İlk kaydınızı yukarıdaki formdan ekleyebilirsiniz.</p>
    <article class="symptom-entry" *ngFor="let item of (items | search:query:['symptom', 'notes'])">
      <strong>{{ item.symptom }}</strong>
      <span>Şiddet: {{ item.severity }}/10</span>
      <span *ngIf="item.notes">{{ item.notes }}</span>
      <time>{{ item.reportedAtUtc | date:'dd.MM.yyyy HH:mm' }}</time>
      <div class="toolbar">
        <button type="button" (click)="edit(item)" [disabled]="saving">Düzenle</button>
        <button type="button" (click)="remove(item)" [disabled]="saving">Sil</button>
        <button type="button" (click)="toggleEpisode(item)" [disabled]="episodeLoading">
          {{ activeEpisodeId === item.id ? 'Epizot ayrıntılarını kapat' : 'Epizot ayrıntılarını görüntüle / düzenle' }}
        </button>
      </div>
      @if (activeEpisodeId === item.id) {
        @if (episodeError) { <p role="alert">{{ episodeError }}</p> }
        <form #episodeForm="ngForm" (ngSubmit)="episodeForm.valid && saveEpisode(item)">
          <label>Başlangıç zamanı<input type="datetime-local" name="onsetAt" [(ngModel)]="episodeDraft.onsetAt"></label>
          <label>Süre (dakika)<input type="number" name="duration" [(ngModel)]="episodeDraft.durationMinutes" min="1" max="10080"></label>
          <label>Vücuttaki yer<input name="bodyLocation" [(ngModel)]="episodeDraft.bodyLocation" maxlength="120"></label>
          <label>Olası tetikleyici (kişisel bildiriminiz)<input name="trigger" [(ngModel)]="episodeDraft.trigger" maxlength="300"></label>
          <label>Rahatlatan etken (kişisel bildiriminiz)<input name="relief" [(ngModel)]="episodeDraft.relief" maxlength="300"></label>
          <label>Eşlik eden belirtiler<textarea name="associated" [(ngModel)]="episodeDraft.associatedSymptoms" maxlength="1000"></textarea></label>
          <label>Günlük aktiviteye etkisi
            <select name="impact" [(ngModel)]="episodeDraft.activityImpact">
              <option value="None">Etkilemedi</option><option value="Mild">Hafif</option>
              <option value="Moderate">Orta</option><option value="Severe">Belirgin</option>
            </select>
          </label>
          <button type="submit" [disabled]="episodeSaving || episodeForm.invalid">Epizot bilgisini kaydet</button>
        </form>
      }
    </article>
    <div class="toolbar page-controls">
      <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
      <span>Sayfa {{ page }} · toplam {{ total }} kayıt</span>
      <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
    </div>
    </section>
    } @else {
      <p class="notice">Belirti günlüğü yalnızca hasta hesabıyla kullanılabilir. Kendi kayıtlarınız için hasta hesabıyla giriş yapın.</p>
    }
    </main>
  `
})
export class SymptomsComponent implements OnInit {
  items: Symptom[] = [];
  query = '';
  symptom = '';
  severity = 1;
  notes = '';
  reportedAt = this.localDateTime(new Date());
  editingId: string | null = null;
  page = 1;
  pageSize = 50;
  total = 0;
  loading = false;
  saving = false;
  failed = false;
  loadError = '';
  analyticsOpen = false;
  analyticsLoading = false;
  analyticsError = '';
  counts: SymptomCounts | null = null;
  topSymptoms: SymptomFrequency[] = [];
  calendar: SymptomCalendarDay[] = [];
  monthlyTrends: SymptomMonthlyTrend[] = [];
  monthlyDisclaimer = '';
  severityDistribution: Array<{ severity: number; count: number }> = [];
  highSeverityDisclaimer = '';
  frequency: SymptomFrequencyDetail | null = null;
  filterSymptomName = '';
  exportLoading = false;
  exportError = '';
  brief: SymptomConsultationBrief | null = null;
  briefLoading = false;
  briefError = '';
  activeEpisodeId: string | null = null;
  episode: SymptomEpisodeProfile | null = null;
  episodeLoading = false;
  episodeSaving = false;
  episodeError = '';
  episodeDraft = {
    onsetAt: '',
    durationMinutes: null as number | null,
    bodyLocation: '',
    trigger: '',
    relief: '',
    associatedSymptoms: '',
    activityImpact: 'None' as SymptomEpisodeProfile['activityImpact']
  };
  routineDays = 7;
  mealName = '';
  mealTime = '';
  mealDescription = '';
  bedtime = '';
  wakeTime = '';
  sleepHours: number | null = null;
  sleepQuality: number | null = null;
  nightAwakenings: number | null = null;
  routineNotes = '';
  routineConsent = false;
  routineLoading = false;
  routineError = '';
  routineResult: RoutineReviewResponse | null = null;
  private readonly analysisWindowDays = 30;

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly insightsApi: SymptomInsightsService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    const session = this.auth.session();
    const patientId = session?.role === 'Patient' ? session.userId : null;
    if (!patientId) {
      this.items = [];
      this.loading = false;
      this.failed = true;
      this.loadError = session ? 'Belirti günlüğü yalnızca hasta hesabıyla kullanılabilir.' : 'Devam etmek için giriş yapın.';
      this.changeDetector.markForCheck();
      return;
    }
    const now = new Date();
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    this.loading = true;
    this.failed = false;
    this.loadError = '';
    this.api.symptoms(patientId, start.toISOString(), now.toISOString(), this.page).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: (error: unknown) => { this.items = []; this.loading = false; this.failed = true; this.loadError = this.apiError(error, 'Belirti kayıtları alınamadı.'); this.changeDetector.markForCheck(); }
    });
  }

  toggleAnalytics(): void {
    this.analyticsOpen = !this.analyticsOpen;
    if (this.analyticsOpen && !this.counts && !this.analyticsLoading) this.loadAnalytics();
  }

  loadAnalytics(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId) { this.analyticsError = 'Özet için giriş yapın.'; return; }
    const range = this.analyticsRange();
    this.analyticsLoading = true;
    this.analyticsError = '';
    forkJoin({
      counts: this.insightsApi.counts(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Özet sayıları alınamadı.')); return of(null); })),
      top: this.insightsApi.topSymptoms(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Sık belirtiler alınamadı.')); return of(null); })),
      calendar: this.insightsApi.calendar(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Takvim alınamadı.')); return of(null); })),
      months: this.insightsApi.monthlyTrends(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Aylık eğilim alınamadı.')); return of(null); })),
      severity: this.insightsApi.severityDistribution(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Şiddet dağılımı alınamadı.')); return of(null); })),
      high: this.insightsApi.highSeverity(patientId, range.fromUtc, range.toUtc).pipe(catchError(error => { this.analyticsError = this.joinErrors(this.analyticsError, this.apiError(error, 'Yüksek şiddetli kayıtlar alınamadı.')); return of(null); }))
    }).subscribe(result => {
      this.counts = result.counts;
      this.topSymptoms = result.top ?? [];
      this.calendar = result.calendar ?? [];
      this.monthlyTrends = result.months?.months ?? [];
      this.monthlyDisclaimer = result.months?.disclaimer ?? '';
      this.severityDistribution = result.severity ?? [];
      this.highSeverityDisclaimer = result.high?.disclaimer ?? '';
      this.analyticsLoading = false;
      this.changeDetector.markForCheck();
    });
  }

  loadListOrder(order: 'latest' | 'oldest'): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.loading) return;
    this.loading = true;
    const request = order === 'latest' ? this.insightsApi.latest(patientId, 20) : this.insightsApi.oldest(patientId, 20);
    request.subscribe({
      next: items => { this.items = items; this.total = items.length; this.page = 1; this.pageSize = 20; this.loading = false; this.failed = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.loading = false; this.failed = true; this.toastr.error(this.apiError(error, 'Belirti kayıtları alınamadı.')); this.changeDetector.markForCheck(); }
    });
  }

  loadByName(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId || !this.filterSymptomName.trim()) return;
    const range = this.analyticsRange();
    this.loading = true;
    this.insightsApi.byName(patientId, this.filterSymptomName.trim(), range.fromUtc, range.toUtc).subscribe({
      next: result => { this.items = result.items; this.total = result.totalCount; this.page = result.page; this.pageSize = result.pageSize; this.loading = false; this.failed = false; this.query = ''; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.items = []; this.loading = false; this.failed = true; this.toastr.error(this.apiError(error, 'Bu belirti için kayıtlar alınamadı.')); this.changeDetector.markForCheck(); }
    });
  }

  loadSeverity(severity: number): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId) return;
    const range = this.analyticsRange();
    this.loading = true;
    this.insightsApi.bySeverity(patientId, severity, range.fromUtc, range.toUtc).subscribe({
      next: result => { this.items = result.items; this.total = result.totalCount; this.page = result.page; this.pageSize = result.pageSize; this.loading = false; this.failed = false; this.query = ''; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.items = []; this.loading = false; this.failed = true; this.toastr.error(this.apiError(error, 'Şiddet filtresi uygulanamadı.')); this.changeDetector.markForCheck(); }
    });
  }

  loadHighSeverity(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId) return;
    const range = this.analyticsRange();
    this.loading = true;
    this.insightsApi.highSeverity(patientId, range.fromUtc, range.toUtc).subscribe({
      next: result => { this.items = result.items; this.total = result.items.length; this.page = 1; this.pageSize = result.items.length || 1; this.highSeverityDisclaimer = result.disclaimer; this.loading = false; this.failed = false; this.query = ''; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.loading = false; this.failed = true; this.toastr.error(this.apiError(error, 'Yüksek şiddetli kayıtlar alınamadı.')); this.changeDetector.markForCheck(); }
    });
  }

  loadFrequency(symptom: string): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId) return;
    const range = this.analyticsRange();
    this.insightsApi.frequency(patientId, symptom, range.fromUtc, range.toUtc).subscribe({
      next: result => { this.frequency = result; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.frequency = null; this.toastr.error(this.apiError(error, 'Belirti sıklığı alınamadı.')); this.changeDetector.markForCheck(); }
    });
  }

  exportCsv(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.exportLoading) return;
    const range = this.analyticsRange();
    this.exportLoading = true; this.exportError = '';
    this.insightsApi.export(patientId, range.fromUtc, range.toUtc).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = `belirti-kayitlari-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.exportLoading = false; this.changeDetector.markForCheck();
      },
      error: (error: unknown) => { this.exportError = this.apiError(error, 'CSV dosyası indirilemedi.'); this.exportLoading = false; this.changeDetector.markForCheck(); }
    });
  }

  loadConsultationBrief(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.briefLoading) return;
    const range = this.analyticsRange();
    this.briefLoading = true; this.briefError = '';
    this.insightsApi.consultationBrief(patientId, range.fromUtc, range.toUtc).subscribe({
      next: result => { this.brief = result; this.briefLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.brief = null; this.briefError = this.apiError(error, 'Görüşme özeti alınamadı.'); this.briefLoading = false; this.changeDetector.markForCheck(); }
    });
  }

  toggleEpisode(item: Symptom): void {
    if (this.activeEpisodeId === item.id) { this.activeEpisodeId = null; this.episode = null; return; }
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.episodeLoading) return;
    this.activeEpisodeId = item.id; this.episodeLoading = true; this.episodeError = ''; this.episode = null;
    this.resetEpisodeDraft();
    this.insightsApi.episode(patientId, item.id).subscribe({
      next: episode => { this.episode = episode; this.setEpisodeDraft(episode); this.episodeLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.episode = null;
        } else {
          this.episodeError = 'Epizot bilgileri alınamadı.';
        }
        this.episodeLoading = false; this.changeDetector.markForCheck();
      }
    });
  }

  saveEpisode(item: Symptom): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.episodeSaving) return;
    const onset = this.episodeDraft.onsetAt ? new Date(this.episodeDraft.onsetAt) : null;
    if (onset && (!Number.isFinite(onset.getTime()) || onset.getTime() > Date.now() + 5 * 60000)) {
      this.episodeError = 'Başlangıç zamanı geçerli olmalı ve gelecekte olamaz.';
      return;
    }
    this.episodeSaving = true; this.episodeError = '';
    this.insightsApi.saveEpisode(patientId, item.id, {
      onsetAtUtc: onset?.toISOString() ?? null,
      durationMinutes: this.episodeDraft.durationMinutes,
      bodyLocation: this.episodeDraft.bodyLocation.trim() || null,
      patientReportedTrigger: this.episodeDraft.trigger.trim() || null,
      patientReportedRelief: this.episodeDraft.relief.trim() || null,
      associatedSymptoms: this.episodeDraft.associatedSymptoms.trim() || null,
      activityImpact: this.episodeDraft.activityImpact
    }).subscribe({
      next: episode => { this.episode = episode; this.setEpisodeDraft(episode); this.episodeSaving = false; this.toastr.success('Epizot bilgisi kaydedildi.'); this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.episodeError = this.apiError(error, 'Epizot bilgisi kaydedilemedi.'); this.episodeSaving = false; this.changeDetector.markForCheck(); }
    });
  }

  async reviewRoutine(): Promise<void> {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.routineLoading || !this.routineConsent) return;
    const hasMeal = !!this.mealName.trim();
    const hasSleep = !!this.bedtime || !!this.wakeTime || this.sleepHours !== null || this.sleepQuality !== null || this.nightAwakenings !== null;
    if (!hasMeal && !hasSleep && !this.routineNotes.trim()) {
      this.routineError = 'En az bir öğün, uyku bilgisi veya rutin notu girin.';
      return;
    }
    const request: RoutineReviewRequest = {
      daysRepresented: this.routineDays,
      meals: hasMeal ? [{ mealName: this.mealName.trim(), time: this.mealTime || null, description: this.mealDescription.trim() || null }] : [],
      typicalBedtime: this.bedtime || null,
      typicalWakeTime: this.wakeTime || null,
      reportedSleepHours: this.sleepHours,
      sleepQuality: this.sleepQuality,
      nightAwakenings: this.nightAwakenings,
      routineNotes: this.routineNotes.trim() || null,
      consultationId: null
    };
    this.routineLoading = true; this.routineError = ''; this.routineResult = null;
    this.insightsApi.reviewRoutine(patientId, request).subscribe({
      next: result => { this.routineResult = result; this.routineLoading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        this.routineError = status === 503 || status === 502
          ? 'AI özeti şu anda alınamadı. İstek verileri işlenmiş olabilir; daha sonra tekrar deneyin.'
          : this.apiError(error, 'Rutin özeti oluşturulamadı.');
        this.routineLoading = false; this.changeDetector.markForCheck();
      }
    });
  }

  save(): void {
    const patientId = this.auth.session()?.userId;
    const date = new Date(this.reportedAt);
    if (!patientId || this.saving) return;
    if (!this.symptom.trim() || !Number.isInteger(this.severity) || this.severity < 1 || this.severity > 10 || Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
      this.toastr.error('Belirti, şiddet ve bildirim zamanını kontrol edin.');
      return;
    }
    const request: SymptomRequest = {
      symptom: this.symptom.trim(), severity: this.severity, notes: this.notes.trim() || null, reportedAtUtc: date.toISOString()
    };
    this.saving = true;
    const operation = this.editingId
      ? this.api.updateSymptom(patientId, this.editingId, request)
      : this.api.createSymptom(patientId, request);
    operation.subscribe({
      next: () => { this.saving = false; this.reset(); this.page = 1; this.toastr.success('Belirti kaydedildi.'); this.load(); },
      error: (error: unknown) => { this.saving = false; this.toastr.error(this.apiError(error, 'Belirti kaydedilemedi.')); this.changeDetector.markForCheck(); }
    });
  }

  edit(item: Symptom): void {
    this.editingId = item.id; this.symptom = item.symptom; this.severity = item.severity;
    this.notes = item.notes ?? ''; this.reportedAt = this.localDateTime(new Date(item.reportedAtUtc));
  }

  async remove(item: Symptom): Promise<void> {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.saving) return;
    const result = await Swal.fire({ title: 'Bu kayıt silinsin mi?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed) return;
    this.saving = true;
    this.api.deleteSymptom(patientId, item.id).subscribe({
      next: () => { this.saving = false; if (this.editingId === item.id) this.reset(); this.page = 1; this.load(); },
      error: (error: unknown) => { this.saving = false; this.toastr.error(this.apiError(error, 'Belirti silinemedi.')); this.changeDetector.markForCheck(); }
    });
  }

  reset(): void {
    this.editingId = null; this.symptom = ''; this.severity = 1; this.notes = ''; this.reportedAt = this.localDateTime(new Date());
  }

  private analyticsRange(): { fromUtc: string; toUtc: string } {
    const to = new Date();
    return { fromUtc: new Date(to.getTime() - this.analysisWindowDays * 86400000).toISOString(), toUtc: to.toISOString() };
  }

  private resetEpisodeDraft(): void {
    this.episodeDraft = { onsetAt: '', durationMinutes: null, bodyLocation: '', trigger: '', relief: '', associatedSymptoms: '', activityImpact: 'None' };
  }

  private setEpisodeDraft(episode: SymptomEpisodeProfile): void {
    const onset = episode.onsetAtUtc ? new Date(episode.onsetAtUtc) : null;
    this.episodeDraft = {
      onsetAt: onset ? this.localDateTime(onset) : '',
      durationMinutes: episode.durationMinutes,
      bodyLocation: episode.bodyLocation ?? '',
      trigger: episode.patientReportedTrigger ?? '',
      relief: episode.patientReportedRelief ?? '',
      associatedSymptoms: episode.associatedSymptoms ?? '',
      activityImpact: episode.activityImpact
    };
  }

  private localDateTime(date: Date): string {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }

  private joinErrors(existing: string, next: string): string {
    return existing ? `${existing} ${next}` : next;
  }

  private apiError(error: unknown, action: string): string {
    if (!(error instanceof HttpErrorResponse)) return `${action} Beklenmeyen bir hata oluştu.`;
    if (error.status === 0) return `${action} API sunucusuna ulaşılamıyor. Sunucunun çalıştığını kontrol edin.`;
    if (error.status === 401) return 'Oturumunuz sona ermiş. Yeniden giriş yapın.';
    if (error.status === 403) return 'Bu işlem için hesabınızın yetkisi yok.';
    if (error.status === 404) return `${action} Kayıt veya API uç noktası bulunamadı (404).`;
    if (error.status === 400) return `${action} İstek bilgileri geçersiz; tarih aralığını ve girişleri kontrol edin.`;
    return `${action} Sunucu hatası (HTTP ${error.status}). Daha sonra tekrar deneyin.`;
  }
}

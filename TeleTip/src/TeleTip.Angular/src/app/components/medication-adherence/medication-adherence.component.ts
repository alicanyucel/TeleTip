import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { Patient, Prescription } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { MedicationAdherenceDay, MedicationAdherenceEntry, MedicationAdherenceReport, MedicationAdherenceService, MedicationAdherenceStatus } from '../../services/medication-adherence.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-medication-adherence',
  imports: [DatePipe, FormsModule, NgTemplateOutlet, RouterLink, SearchPipe, SearchBoxComponent],
  styles: [`
    .page { display:grid; gap:1rem; max-width:1000px; margin:0 auto; }
    .page-head, .section-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.75rem; }
    .page-head h1, .section-head h2 { margin:.25rem 0; }
    .panel, .entry { padding:1rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .panel { display:grid; gap:.8rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); gap:.75rem; }
    .metric { display:grid; gap:.25rem; padding:.85rem; border-radius:9px; background:var(--page-bg); }
    .metric strong { color:var(--accent); font-size:1.35rem; }
    .entry { display:grid; gap:.5rem; margin:.65rem 0; }
    .entry-top { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.5rem; }
    .entry-actions { display:flex; flex-wrap:wrap; gap:.5rem; }
    .disclaimer { padding:.85rem; border-left:4px solid var(--notice-border); background:var(--notice-bg); }
    .expiry-normal { color: var(--muted); }
    .expiry-soon { color: #b54708; font-weight:700; }
    .expiry-expired { color: #b42318; font-weight:700; }
    @media(max-width:600px) { .page { gap:.75rem; } .panel { padding:.85rem; } }
  `],
  template: `
    <main class="page">
      <a routerLink="/dashboard">← Genel bakış</a>
      <header class="page-head">
        <div><p class="eyebrow">İLAÇ TAKİBİ</p><h1>İlaç kullanım günlüğü</h1>
          <p class="muted">Yalnızca sizin kaydettiğiniz doz olaylarını gösterir.</p></div>
        <button type="button" (click)="load()" [disabled]="loading || saving">Yenile</button>
      </header>
      <p class="disclaimer">Bu günlük reçete planı veya klinik uyum skoru değildir. Kayıt bulunmaması dozun alınmadığını göstermez; dozla ilgili kararlar için doktorunuzun talimatlarını izleyin.</p>

      @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
        <section class="panel">
          <h2>Hasta seçin</h2>
          @if (patientsFailed) { <p role="alert">Hasta listesi alınamadı. <button type="button" (click)="loadPatients()">Yeniden dene</button></p> }
          <label>Hasta
            <select [(ngModel)]="patientId" (ngModelChange)="load()" [disabled]="loading || saving">
              <option value="">Hasta seçin</option>
              @for (patient of patients; track patient.id) { <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option> }
            </select>
          </label>
        </section>
      }

      @if (loading) { <p role="status">İlaç kayıtları yükleniyor…</p> }
      @if (failed) { <p role="alert">İlaç bilgileri yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
      @if (patientId && !loading && !failed) {
        <section class="panel">
          <div class="section-head"><div><h2>Bugün</h2><p class="muted">Bugün için kaydedilmiş dozlar</p></div></div>
          @if (auth.session()?.role === 'Patient') { <button type="button" (click)="addEntry()" [disabled]="saving || medications.length === 0">Doz olayı ekle</button> }
          @if (todayFailed) { <p role="alert">Bugünün kayıtları alınamadı. <button type="button" (click)="load()">Yeniden dene</button></p> }
          @if (today.length === 0) { <p>Bugün için kayıtlı doz olayı yok.</p> }
          @for (entry of today; track entry.id) { <ng-container *ngTemplateOutlet="entryCard; context: { $implicit: entry }" /> }
        </section>

        <section class="panel">
          <div class="section-head"><div><h2>Son 30 günün özeti</h2><p class="muted">{{ summary?.disclaimer }}</p></div>
            <button type="button" (click)="loadOverview()" [disabled]="loading">Özeti yenile</button></div>
          @if (summary) {
            <div class="grid">
              <div class="metric"><span>Kaydedilen olay</span><strong>{{ summary.totalEvents }}</strong></div>
              <div class="metric"><span>Alındı olarak kaydedilen</span><strong>{{ countStatus(summary.statusCounts, 'Taken') }}</strong></div>
              <div class="metric"><span>Gecikti olarak kaydedilen</span><strong>{{ countStatus(summary.statusCounts, 'Delayed') }}</strong></div>
              <div class="metric"><span>Atlandı olarak kaydedilen</span><strong>{{ countStatus(summary.statusCounts, 'Skipped') }}</strong></div>
            </div>
          }
          @if (overviewFailed) { <p role="alert">Özet görünümü alınamadı. <button type="button" (click)="loadOverview()">Yeniden dene</button></p> }
          @if (days.length) {
            <h3>Günlük görünüm</h3>
            <div class="grid">
              @for (day of days; track day.dateUtc) {
                <div class="metric"><strong>{{ day.dateUtc | date:'dd.MM' }}</strong>
                  <span>{{ day.taken }} alındı · {{ day.delayed }} gecikti · {{ day.skipped }} atlandı</span></div>
              }
              @if (trends.length) {
                <h3>Son 30 günün değişimi</h3>
                <div class="grid">
                  @for (trend of trends; track trend.dateUtc + trend.status) {
                    <div class="metric"><strong>{{ trend.count }}</strong><span>{{ trend.dateUtc | date:'dd.MM.yyyy' }} · {{ statusLabel(trend.status) }}</span></div>
                  }
                </div>
              }
            </div>
          }
          @if (report) { <div class="notice"><strong>Dönem özeti</strong><p>{{ report.fromUtc | date:'dd.MM.yyyy' }} – {{ report.toUtc | date:'dd.MM.yyyy' }} · {{ report.totalEvents }} kayıt</p><p>{{ report.disclaimer }}</p></div> }
          <div class="toolbar">
            <button type="button" (click)="loadWeeklyReport()" [disabled]="saving">Bu haftanın özeti</button>
            <button type="button" (click)="loadMonthlyReport()" [disabled]="saving">Bu ayın özeti</button>
            <button type="button" (click)="loadExceptions('skipped')" [disabled]="saving">Atlanan kayıtlar</button>
            <button type="button" (click)="loadExceptions('delayed')" [disabled]="saving">Geciken kayıtlar</button>
          </div>
          @if (reportFailed) { <p role="alert">{{ reportFailed }}</p> }
        </section>

        <section class="panel">
          <div class="section-head"><div><h2>Aktif reçeteler</h2><p class="muted">Reçete geçmişinden bir ilaç seçerek kayıtlarını inceleyin.</p></div></div>
          @if (medications.length === 0) { <p>Aktif reçete bulunamadı.</p> }
          @for (medication of medications; track medication.id) {
            <article class="entry">
              <div class="entry-top"><strong>{{ medication.medicationName }}</strong><span>{{ medication.dosage }}</span></div>
              <p>{{ medication.instructions }}</p>
              @if (medication.expiresAt) {
                <p [class]="expiryWarningClass(medication)">
                  <i class="fa-solid fa-calendar-day" aria-hidden="true"></i>
                  Son kullanım tarihi: {{ medication.expiresAt | date:'dd.MM.yyyy HH:mm' }}
                  @if (expiryDaysRemaining(medication) !== null) {
                    · {{ expiryDaysRemaining(medication) }} gün kaldı
                  }
                </p>
              }
              <button type="button" (click)="selectPrescription(medication)" [disabled]="loading">
                {{ selectedPrescription?.id === medication.id ? 'Seçili' : 'Doz geçmişini görüntüle' }}
              </button>
            </article>
          }
          @if (selectedPrescription) {
            <div class="notice">
              <strong>{{ selectedPrescription.medicationName }} · {{ prescriptionSummary?.total ?? 0 }} kaydedilmiş olay</strong>
              @if (prescriptionSummary) { <p>{{ prescriptionSummary.disclaimer }}</p> }
              @for (entry of prescriptionEntries; track entry.id) { <ng-container *ngTemplateOutlet="entryCard; context: { $implicit: entry }" /> }
              @if (prescriptionTotal > prescriptionEntries.length) {
                <button type="button" (click)="loadPrescriptionPage(prescriptionPage + 1)" [disabled]="loading">Daha eski kayıtları getir</button>
              }
            </div>
          }
        </section>

        <section class="panel">
          <div class="section-head"><div><h2>Kayıtlı doz olayları</h2><p class="muted">Son 30 gün · arama bu listedeki kayıtlarla sınırlıdır.</p></div></div>
          <div class="toolbar">
            <button type="button" [attr.aria-pressed]="!statusFilter" (click)="filterBy(null)">Tümü</button>
            <button type="button" [attr.aria-pressed]="statusFilter === 'Taken'" (click)="filterBy('Taken')">Alındı</button>
            <button type="button" [attr.aria-pressed]="statusFilter === 'Delayed'" (click)="filterBy('Delayed')">Gecikti</button>
            <button type="button" [attr.aria-pressed]="statusFilter === 'Skipped'" (click)="filterBy('Skipped')">Atlandı</button>
          </div>
          <app-search-box label="Notlarda ara" [(query)]="query" [pageOnly]="true" [count]="(entries | search:query:['notes']).length" />
          @if (entries.length === 0) { <p>Bu filtrede kayıt bulunamadı.</p> }
          @for (entry of (entries | search:query:['notes']); track entry.id) {
            <ng-container *ngTemplateOutlet="entryCard; context: { $implicit: entry }" />
          }
          @if (total > entries.length) {
            <div class="toolbar"><button type="button" (click)="loadPage(page + 1)" [disabled]="loading">Daha eski kayıtları getir</button><span>{{ entries.length }} / {{ total }}</span></div>
          }
        </section>
      }

      <ng-template #entryCard let-entry>
        <article class="entry">
          <div class="entry-top"><strong>{{ medicationName(entry.prescriptionId) }}</strong><span>{{ statusLabel(entry.status) }}</span></div>
          <span>Planlanan: {{ entry.scheduledAtUtc | date:'dd.MM.yyyy HH:mm' }}</span>
          @if (entry.recordedAtUtc) { <span>Kaydedilen: {{ entry.recordedAtUtc | date:'dd.MM.yyyy HH:mm' }}</span> }
          @if (entry.notes) { <p>{{ entry.notes }}</p> }
          @if (auth.session()?.role === 'Patient') {
            <div class="entry-actions">
              @if (entry.status !== 'Taken') { <button type="button" (click)="setStatus(entry, 'Taken')" [disabled]="saving">Alındı olarak kaydet</button> }
              @if (entry.status !== 'Skipped') { <button type="button" (click)="setStatus(entry, 'Skipped')" [disabled]="saving">Atlandı olarak kaydet</button> }
              <button type="button" (click)="editEntry(entry)" [disabled]="saving">Düzenle</button>
              <button type="button" (click)="removeEntry(entry)" [disabled]="saving">Sil</button>
            </div>
          }
        </article>
      </ng-template>
    </main>
  `
})
export class MedicationAdherenceComponent implements OnInit {
  patients: Patient[] = [];
  patientsFailed = false;
  patientId = '';
  medications: Prescription[] = [];
  selectedPrescription: Prescription | null = null;
  prescriptionEntries: MedicationAdherenceEntry[] = [];
  prescriptionSummary: { total: number; disclaimer: string } | null = null;
  prescriptionTotal = 0;
  prescriptionPage = 1;
  today: MedicationAdherenceEntry[] = [];
  todayFailed = false;
  entries: MedicationAdherenceEntry[] = [];
  days: MedicationAdherenceDay[] = [];
  trends: Array<{ dateUtc: string; status: MedicationAdherenceStatus; count: number }> = [];
  overviewFailed = false;
  summary: { totalEvents: number; statusCounts: Array<{ status: MedicationAdherenceStatus; count: number }>; disclaimer: string } | null = null;
  report: MedicationAdherenceReport | null = null;
  reportFailed = '';
  query = '';
  page = 1;
  total = 0;
  statusFilter: MedicationAdherenceStatus | null = null;
  loading = false;
  failed = false;
  saving = false;
  private loadRevision = 0;

  constructor(
    public readonly auth: AuthService,
    private readonly api: MedicationAdherenceService,
    private readonly telecare: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const session = this.auth.session();
    if (session?.role === 'Patient') { this.patientId = session.userId; this.load(); }
    else if (session?.role === 'Doctor' || session?.role === 'Admin') this.loadPatients();
  }

  loadPatients(): void {
    this.patientsFailed = false;
    this.telecare.patients().subscribe({
      next: patients => { this.patients = patients; this.changeDetector.markForCheck(); },
      error: () => { this.patientsFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  load(): void {
    const revision = ++this.loadRevision;
    if (!this.patientId) {
      this.medications = []; this.today = []; this.entries = []; this.days = []; this.trends = [];
      this.summary = null; this.report = null; this.selectedPrescription = null;
      this.prescriptionEntries = []; this.prescriptionSummary = null;
      this.total = 0; this.loading = false; this.failed = false; this.todayFailed = false; this.overviewFailed = false;
      this.changeDetector.markForCheck();
      return;
    }
    this.loading = true; this.failed = false; this.reportFailed = ''; this.page = 1;
    this.todayFailed = false; this.overviewFailed = false;
    this.selectedPrescription = null; this.prescriptionEntries = []; this.prescriptionSummary = null;
    const range = this.range();
    this.api.medications(this.patientId).subscribe({
      next: medications => { if (revision !== this.loadRevision) return; this.medications = medications; this.changeDetector.markForCheck(); },
      error: () => { if (revision !== this.loadRevision) return; this.medications = []; this.toastr.error('Aktif reçeteler alınamadı.'); this.changeDetector.markForCheck(); }
    });
    this.api.today(this.patientId).subscribe({
      next: today => { if (revision !== this.loadRevision) return; this.today = today; this.changeDetector.markForCheck(); },
      error: () => { if (revision !== this.loadRevision) return; this.today = []; this.todayFailed = true; this.changeDetector.markForCheck(); }
    });
    this.loadOverview(revision);
    this.loadPage(1, revision);
  }

  loadOverview(revision = this.loadRevision): void {
    if (!this.patientId) return;
    const range = this.range();
    this.api.summary(this.patientId, range.fromUtc, range.toUtc).subscribe({
      next: value => { if (revision !== this.loadRevision) return; this.summary = value; this.changeDetector.markForCheck(); },
      error: () => { if (revision !== this.loadRevision) return; this.summary = null; this.overviewFailed = true; this.changeDetector.markForCheck(); }
    });
    this.api.calendar(this.patientId, range.fromUtc, range.toUtc).subscribe({
      next: value => { if (revision !== this.loadRevision) return; this.days = Array.isArray(value) ? value : value.days; this.changeDetector.markForCheck(); },
      error: () => { if (revision !== this.loadRevision) return; this.days = []; this.overviewFailed = true; this.changeDetector.markForCheck(); }
    });
    this.api.trends(this.patientId, range.fromUtc, range.toUtc).subscribe({
      next: items => { if (revision !== this.loadRevision) return; this.trends = items; this.changeDetector.markForCheck(); },
      error: () => { if (revision !== this.loadRevision) return; this.trends = []; this.overviewFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  loadPage(page: number, revision = this.loadRevision): void {
    if (!this.patientId || page < 1) return;
    this.loading = true;
    const range = this.range();
    this.api.entries(this.patientId, range.fromUtc, range.toUtc, page, this.statusFilter ?? undefined).subscribe({
      next: result => {
        if (revision !== this.loadRevision) return;
        this.entries = result.items; this.total = result.totalCount; this.page = result.page;
        this.loading = false; this.failed = false; this.changeDetector.markForCheck();
      },
      error: () => { if (revision !== this.loadRevision) return; this.entries = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  filterBy(status: MedicationAdherenceStatus | null): void { this.statusFilter = status; this.query = ''; this.loadPage(1); }

  selectPrescription(prescription: Prescription): void {
    this.selectedPrescription = prescription; this.prescriptionPage = 1; this.prescriptionEntries = [];
    this.loadPrescriptionPage(1);
    this.api.prescriptionSummary(this.patientId, prescription.id).subscribe({
      next: value => { this.prescriptionSummary = value; this.changeDetector.markForCheck(); },
      error: () => { this.prescriptionSummary = null; this.changeDetector.markForCheck(); }
    });
  }

  loadPrescriptionPage(page: number): void {
    const prescription = this.selectedPrescription;
    if (!prescription || page < 1) return;
    this.loading = true;
    this.api.prescriptionEntries(this.patientId, prescription.id, page).subscribe({
      next: result => {
        this.prescriptionEntries = [...this.prescriptionEntries, ...result.items];
        this.prescriptionTotal = result.totalCount; this.prescriptionPage = result.page;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; this.toastr.error('Reçete geçmişi alınamadı.'); this.changeDetector.markForCheck(); }
    });
  }

  async addEntry(): Promise<void> {
    if (this.auth.session()?.role !== 'Patient' || !this.medications.length || this.saving) return;
    const choices = this.medications.map(item => `<option value="${item.id}">${this.escape(item.medicationName)}</option>`).join('');
    const result = await Swal.fire({
      title: 'Doz olayı ekle',
      html: `<label class="swal2-label">Reçete<select id="medication-prescription" class="swal2-select">${choices}</select></label>
        <label class="swal2-label">Planlanan zaman<input id="medication-time" type="datetime-local" class="swal2-input"></label>
        <label class="swal2-label">Durum<select id="medication-status" class="swal2-select"><option value="Taken">Alındı</option><option value="Delayed">Gecikti</option><option value="Skipped">Atlandı</option></select></label>
        <label class="swal2-label">Not<textarea id="medication-notes" maxlength="1000" class="swal2-textarea"></textarea></label>`,
      focusConfirm: false, showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç',
      preConfirm: () => ({
        prescriptionId: (document.getElementById('medication-prescription') as HTMLSelectElement).value,
        scheduledAtUtc: (document.getElementById('medication-time') as HTMLInputElement).value,
        status: (document.getElementById('medication-status') as HTMLSelectElement).value as MedicationAdherenceStatus,
        notes: (document.getElementById('medication-notes') as HTMLTextAreaElement).value.trim() || null
      })
    });
    const value = result.value;
    if (!value?.prescriptionId || !value.scheduledAtUtc || this.saving) return;
    this.saving = true;
    this.api.create(this.patientId, { ...value, scheduledAtUtc: new Date(value.scheduledAtUtc).toISOString(), recordedAtUtc: new Date().toISOString() }).subscribe({
      next: () => { this.saving = false; this.toastr.success('Doz olayı kaydedildi.'); this.load(); },
      error: () => { this.saving = false; this.toastr.error('Doz olayı kaydedilemedi. Tarih ve reçete durumunu kontrol edin.'); this.changeDetector.markForCheck(); }
    });
  }

  setStatus(entry: MedicationAdherenceEntry, status: MedicationAdherenceStatus): void {
    if (this.auth.session()?.role !== 'Patient' || this.saving) return;
    this.saving = true;
    const operation = status === 'Taken' ? this.api.confirm(this.patientId, entry.id) : this.api.skip(this.patientId, entry.id);
    operation.subscribe({
      next: () => { this.saving = false; this.load(); },
      error: () => { this.saving = false; this.toastr.error('Kayıt güncellenemedi.'); this.changeDetector.markForCheck(); }
    });
  }

  async editEntry(entry: MedicationAdherenceEntry): Promise<void> {
    if (this.auth.session()?.role !== 'Patient' || this.saving) return;
    this.api.entry(this.patientId, entry.id).subscribe({
      next: current => void this.openEdit(current),
      error: () => this.toastr.error('Kayıt ayrıntısı alınamadı.')
    });
  }

  private async openEdit(entry: MedicationAdherenceEntry): Promise<void> {
    const result = await Swal.fire({
      title: 'Doz kaydını düzenle',
      html: `<label class="swal2-label">Durum<select id="edit-medication-status" class="swal2-select">
        <option value="Taken" ${entry.status === 'Taken' ? 'selected' : ''}>Alındı</option>
        <option value="Delayed" ${entry.status === 'Delayed' ? 'selected' : ''}>Gecikti</option>
        <option value="Skipped" ${entry.status === 'Skipped' ? 'selected' : ''}>Atlandı</option></select></label>
        <label class="swal2-label">Planlanan zaman<input id="edit-medication-time" type="datetime-local" class="swal2-input" value="${this.localDateTime(entry.scheduledAtUtc)}"></label>
        <label class="swal2-label">Not<textarea id="edit-medication-notes" maxlength="1000" class="swal2-textarea">${this.escape(entry.notes ?? '')}</textarea></label>`,
      showCancelButton: true, confirmButtonText: 'Güncelle', cancelButtonText: 'Vazgeç',
      preConfirm: () => ({
        status: (document.getElementById('edit-medication-status') as HTMLSelectElement).value as MedicationAdherenceStatus,
        scheduledAtUtc: (document.getElementById('edit-medication-time') as HTMLInputElement).value,
        notes: (document.getElementById('edit-medication-notes') as HTMLTextAreaElement).value.trim() || null
      })
    });
    if (!result.value?.scheduledAtUtc || this.saving) return;
    this.saving = true;
    this.api.update(this.patientId, entry.id, { ...result.value, scheduledAtUtc: new Date(result.value.scheduledAtUtc).toISOString(), recordedAtUtc: new Date().toISOString() }).subscribe({
      next: () => { this.saving = false; this.toastr.success('Kayıt güncellendi.'); this.load(); },
      error: () => { this.saving = false; this.toastr.error('Kayıt güncellenemedi.'); this.changeDetector.markForCheck(); }
    });
  }

  async removeEntry(entry: MedicationAdherenceEntry): Promise<void> {
    if (this.auth.session()?.role !== 'Patient' || this.saving) return;
    const result = await Swal.fire({ title: 'Doz kaydı silinsin mi?', text: 'Bu işlem yalnızca sizin günlüğünüzdeki kaydı kaldırır.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.saving) return;
    this.saving = true;
    this.api.delete(this.patientId, entry.id).subscribe({
      next: () => { this.saving = false; this.toastr.success('Kayıt kaldırıldı.'); this.load(); },
      error: () => { this.saving = false; this.toastr.error('Kayıt silinemedi.'); this.changeDetector.markForCheck(); }
    });
  }

  loadExceptions(kind: 'skipped' | 'delayed'): void {
    const range = this.range();
    const request = kind === 'skipped'
      ? this.api.skipped(this.patientId, range.fromUtc, range.toUtc)
      : this.api.delayed(this.patientId, range.fromUtc, range.toUtc);
    request.subscribe({
      next: items => { this.entries = items; this.total = items.length; this.page = 1; this.statusFilter = kind === 'skipped' ? 'Skipped' : 'Delayed'; this.changeDetector.markForCheck(); },
      error: () => { this.reportFailed = 'İstenen doz kayıtları yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }

  loadWeeklyReport(): void {
    const date = new Date();
    const day = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - day);
    this.api.weeklyReport(this.patientId, date.toISOString().slice(0, 10)).subscribe({
      next: report => { this.report = report; this.reportFailed = ''; this.changeDetector.markForCheck(); },
      error: () => { this.reportFailed = 'Haftalık özet alınamadı.'; this.changeDetector.markForCheck(); }
    });
  }

  loadMonthlyReport(): void {
    const now = new Date();
    this.api.monthlyReport(this.patientId, now.getUTCFullYear(), now.getUTCMonth() + 1).subscribe({
      next: report => { this.report = report; this.reportFailed = ''; this.changeDetector.markForCheck(); },
      error: () => { this.reportFailed = 'Aylık özet alınamadı.'; this.changeDetector.markForCheck(); }
    });
  }

  countStatus(counts: Array<{ status: MedicationAdherenceStatus; count: number }>, status: MedicationAdherenceStatus): number {
    return counts.find(item => item.status === status)?.count ?? 0;
  }
  statusLabel(status: MedicationAdherenceStatus): string { return ({ Taken: 'Alındı olarak kaydedildi', Delayed: 'Gecikti olarak kaydedildi', Skipped: 'Atlandı olarak kaydedildi' })[status]; }
  medicationName(id: string): string { return this.medications.find(item => item.id === id)?.medicationName ?? 'İlaç kaydı'; }
  expiryDaysRemaining(medication: Prescription): number | null {
    if (!medication.expiresAt) return null;
    const expiresAt = new Date(medication.expiresAt);
    if (!Number.isFinite(expiresAt.getTime())) return null;
    return Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 86400000));
  }
  expiryWarningClass(medication: Prescription): string {
    if (!medication.expiresAt) return 'expiry-normal';
    const expiresAt = new Date(medication.expiresAt);
    if (!Number.isFinite(expiresAt.getTime())) return 'expiry-normal';
    if (expiresAt.getTime() <= Date.now()) return 'expiry-expired';
    if (expiresAt.getTime() - Date.now() <= 14 * 86400000) return 'expiry-soon';
    return 'expiry-normal';
  }
  private range(): { fromUtc: string; toUtc: string } {
    const to = new Date();
    return { fromUtc: new Date(to.getTime() - 30 * 86400000).toISOString(), toUtc: to.toISOString() };
  }
  private localDateTime(value: string): string {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  private escape(value: string): string {
    return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
  }
}

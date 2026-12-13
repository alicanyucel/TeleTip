import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import Swal from 'sweetalert2';
import { Doctor, Patient } from '../../models/telecare.model';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchPipe } from '../../pipe/search.pipe';
import { AuthService } from '../../services/auth.service';
import { RadiologyOrder, RadiologyOrderRequest, RadiologyPriority, RadiologyReport, RadiologyReportRequest, RadiologyService, RadiologyVerification } from '../../services/radiology.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-radiology',
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Radyoloji</h1>
    <p>Bu ekran görüntüleyici değildir. Taslak ve ön raporlar nihai değerlendirme değildir. Kritik sonuçların bildirim teslimi bu ekran tarafından garanti edilmez.</p>
    <button type="button" (click)="load()" [disabled]="loading || workLoading || busy">Kayıtları yenile</button>
    @if (loading) { <p>Kayıtlar yükleniyor…</p> }
    @if (failed) { <p role="alert">İstekler veya raporlar yüklenemedi. Listeyi yenileyin.</p> }
    @if (uncertain) { <p role="alert">İşlem sonucu doğrulanamadı. Tekrar denemeden önce kayıtları yenileyip durumu kontrol edin. Kritik sonuç onayı için durum liste ekranında gösterilmez; tekrar denemeden önce ilgili süreçten doğrulayın.</p> }
    @if (message) { <p role="alert">{{ message }}</p> }
    @if (notice) { <p role="status">{{ notice }}</p> }

    @if (auth.session()?.role === 'Doctor') {
      @if (lookupsFailed) { <p role="alert">Hasta veya doktor listesi yüklenemedi. <button type="button" (click)="loadLookups()">Tekrar dene</button></p> }
      <form class="form-card" #orderForm="ngForm" (ngSubmit)="orderForm.valid && saveOrder()">
        <h2>{{ editingOrderId ? 'İsteği düzenle' : 'Radyoloji isteği oluştur' }}</h2>
        @if (!editingOrderId) {
          <label>Hasta<select name="patientId" [(ngModel)]="patientId" required>
            <option value="">Hasta seçin</option>
            @for (patient of patients; track patient.id) { <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option> }
          </select></label>
        }
        <label>İstenen tetkik<input name="exam" [(ngModel)]="exam" maxlength="300" required></label>
        <label>Klinik endikasyon<textarea name="indication" [(ngModel)]="indication" maxlength="4000" required></textarea></label>
        <label>Öncelik<select name="priority" [(ngModel)]="priority">
          <option [ngValue]="0">Rutin</option><option [ngValue]="1">Acil</option><option [ngValue]="2">Kritik</option>
        </select></label>
        <label>DICOM kayıt numarası (isteğe bağlı)<input name="dicomStudyId" [(ngModel)]="dicomStudyId"></label>
        <p>DICOM kaydı seçilen hastaya ait olmalıdır. Numara <a routerLink="/dicom">DICOM kayıtlarından</a> alınabilir.</p>
        <button type="submit" [disabled]="orderForm.invalid || blocked || (!editingOrderId && lookupsFailed)">Kaydet</button>
        @if (editingOrderId) { <button type="button" (click)="resetOrderForm()" [disabled]="busy">Vazgeç</button> }
      </form>
      <h2>İş listesi</h2>
      <p>Bekleyen ve size atanmış, en fazla 200 iş. Atanmamış işlerin atamasını isteği oluşturan doktor yapar.</p>
      <button type="button" (click)="loadWorklist()" [disabled]="blocked">İş listesini getir</button>
      @if (workLoading) { <p>İş listesi yükleniyor…</p> }
      @if (workFailed) { <p role="alert">İş listesi yüklenemedi.</p> }
      @if (workLoaded) {
        <app-search-box label="İş listesinde ara" [(query)]="workQuery" [(page)]="workPage" [paginate]="true" [count]="(worklist | search:workQuery:['requestedExam', 'clinicalIndication']).length" />
        @if (worklist.length === 0) { <p>İş bulunamadı.</p> }
        @for (item of (worklist | search:workQuery:['requestedExam', 'clinicalIndication'] | paginate:workPage); track item.id) {
          <article class="card list-item"><strong>{{ item.requestedExam }}</strong>
            <span>{{ orderStatus(item.status) }} · {{ priorityLabel(item.priority) }} · {{ item.assignedRadiologistId ? 'Atanmış' : 'Atanmamış' }}</span>
            @if (canViewOrder(item)) { <button type="button" (click)="openOrder(item.id)" [disabled]="blocked">Ayrıntılar</button> }
          </article>
        }
      }
    }
    <h2>Radyoloji istekleri</h2>
    <p>Sunucu en fazla 200 kayıt döndürür; arama yalnızca yüklenen kayıtları kapsar.</p>
    <app-search-box label="İsteklerde ara" [(query)]="orderQuery" [(page)]="orderPage" [paginate]="true" [count]="(orders | search:orderQuery:['requestedExam', 'clinicalIndication']).length" />
    @if (!loading && !failed && orders.length === 0) { <p>İstek bulunamadı.</p> }
    @for (item of (orders | search:orderQuery:['requestedExam', 'clinicalIndication'] | paginate:orderPage); track item.id) {
      <article class="card list-item">
        <strong>{{ item.requestedExam }}</strong><span>{{ orderStatus(item.status) }} · {{ priorityLabel(item.priority) }}</span>
        <time>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
        <button type="button" (click)="openOrder(item.id)" [disabled]="blocked">Ayrıntılar</button>
      </article>
    }
    @if (selectedOrder; as item) {
      <section class="card">
        <h3>İstek: {{ item.requestedExam }}</h3>
        <p>Hasta: {{ item.patientId }} · Durum: {{ orderStatus(item.status) }} · Öncelik: {{ priorityLabel(item.priority) }}</p>
        <p>Endikasyon: {{ item.clinicalIndication }}</p>
        <p>DICOM kayıt numarası: {{ item.dicomStudyId || 'Yok' }} · Atanan doktor: {{ item.assignedRadiologistId || 'Yok' }}</p>
        @if (isOrderingDoctor(item)) {
          <div class="toolbar">
            @if (item.status === 0 || item.status === 1) { <button type="button" (click)="editOrder(item)" [disabled]="blocked">İsteği düzenle</button> }
            @if (item.status < 3) { <button type="button" (click)="cancelOrder(item)" [disabled]="blocked">İsteği iptal et</button> }
          </div>
          @if (item.status < 3) {
            <form #assignForm="ngForm" (ngSubmit)="assignForm.valid && assign(item)">
              <label>Atanacak doktor<select name="radiologistId" [(ngModel)]="radiologistId" required>
                <option value="">Doktor seçin</option>
                @for (doctor of doctors; track doctor.id) { <option [value]="doctor.id">{{ doctor.firstName }} {{ doctor.lastName }} · {{ doctor.specialization }}</option> }
              </select></label>
              <button type="submit" [disabled]="blocked || lookupsFailed || assignForm.invalid">Ata / yeniden ata</button>
            </form>
            <p>Atanacak kişinin radyoloji yetkinliğini ayrıca doğrulayın; seçim listesi uzmanlık doğrulaması yapmaz.</p>
          }
        }
        @if (isAssignedDoctor(item)) {
          @if (item.status === 1) { <button type="button" (click)="startOrder(item)" [disabled]="blocked">İncelemeyi başlat</button> }
          @if (item.status === 2) { <button type="button" (click)="completeOrder(item)" [disabled]="blocked">İsteği tamamla</button><p>Tamamlama için ön veya nihai rapor gerekir.</p> }
          @if (item.status === 1 || item.status === 2) { <button type="button" (click)="newReport(item)" [disabled]="blocked">Bu istek için rapor oluştur</button> }
        }
      </section>
    }
    <h2>Radyoloji raporları</h2>
    <p>Sunucu en fazla 200 rapor döndürür; arama yalnızca yüklenen kayıtları kapsar.</p>
    <app-search-box label="Raporlarda ara" [(query)]="reportQuery" [(page)]="reportPage" [paginate]="true" [count]="(reports | search:reportQuery:['findings', 'impression', 'recommendation']).length" />
    @if (!loading && !failed && reports.length === 0) { <p>Rapor bulunamadı.</p> }
    @for (item of (reports | search:reportQuery:['findings', 'impression', 'recommendation'] | paginate:reportPage); track item.id) {
      <article class="card list-item">
        <strong>{{ reportStatus(item.status) }} @if (item.isCriticalResult) { · Kritik sonuç } </strong>
        <span>{{ item.impression }}</span><time>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
        <button type="button" (click)="openReport(item.id)" [disabled]="blocked">Ayrıntılar</button>
      </article>
    }
    @if (selectedReport; as report) {
      <section class="card">
        <h3>Rapor · {{ reportStatus(report.status) }}</h3>
        @if (report.status !== 2) { <p>Bu rapor nihai imzalı rapor durumunda değildir.</p> }
        @if (report.isCriticalResult) { <p role="alert">Kritik sonuç olarak işaretlenmiş. Uygulama içi onay, bildirimin teslimini veya klinik işlemin tamamlandığını garanti etmez.</p> }
        <p>Bulgular: {{ report.findings }}</p><p>Sonuç: {{ report.impression }}</p>
        @if (report.recommendation) { <p>Öneri: {{ report.recommendation }}</p> }
        <p>İstek: {{ report.radiologyOrderId }} · İmza zamanı: {{ report.signedAtUtc ? (report.signedAtUtc | date:'dd.MM.yyyy HH:mm') : 'Yok' }}</p>
        <button type="button" (click)="verify(report)" [disabled]="blocked">Bütünlüğü kontrol et</button>
        @if (verification; as result) {
          <p role="status">Sunucu bütünlük sonucu: {{ result.isValid ? 'Geçerli' : 'Geçersiz veya imza yok' }}.
            Bu kontrol resmi elektronik imza veya imzalayanın kimlik doğrulaması değildir.</p>
        }
        @if (isReportOwner(report)) {
          @if (report.status === 0 || report.status === 1) {
            <button type="button" (click)="editReport(report, false)" [disabled]="blocked">Raporu düzenle</button>
          }
          @if (report.status === 0) {
            <button type="button" (click)="preliminary(report)" [disabled]="blocked">Ön rapora al</button>
            <button type="button" (click)="deleteReport(report)" [disabled]="blocked">Taslağı sil</button>
          }
          @if (report.status !== 2) { <button type="button" (click)="sign(report)" [disabled]="blocked">Raporu imzala</button> }
          @if (report.status === 2) { <button type="button" (click)="editReport(report, true)" [disabled]="blocked">Düzeltme oluştur</button> }
        }
        @if (canAcknowledge(report)) {
          <button type="button" (click)="acknowledge(report)" [disabled]="blocked">Kritik sonucu gördüm</button>
          <p>Önceki onay durumu bu ekranda görüntülenemez.</p>
        }
      </section>
    }
    @if (reportMode) {
      <form class="form-card" #reportForm="ngForm" (ngSubmit)="reportForm.valid && saveReport()">
        <h3>{{ reportMode === 'create' ? 'Rapor oluştur' : reportMode === 'amend' ? 'Rapor düzeltmesi' : 'Raporu düzenle' }}</h3>
        <p>İstek: {{ reportOrderId }}</p>
        <label>Bulgular<textarea name="findings" [(ngModel)]="findings" maxlength="10000" required></textarea></label>
        <label>Sonuç<textarea name="impression" [(ngModel)]="impression" maxlength="4000" required></textarea></label>
        <label>Öneri<textarea name="recommendation" [(ngModel)]="recommendation"></textarea></label>
        @if (reportMode !== 'amend') { <label><input type="checkbox" name="critical" [(ngModel)]="critical"> Kritik sonuç</label> }
        @if (reportMode === 'amend') { <p>Düzeltme mevcut bütünlük imzasını kaldırır; raporun yeniden imzalanması gerekir.</p> }
        <button type="submit" [disabled]="reportForm.invalid || blocked">Kaydet</button>
        <button type="button" (click)="resetReportForm()" [disabled]="busy">Vazgeç</button>
      </form>
    }
  `
})
export class RadiologyComponent implements OnInit {
  orders: RadiologyOrder[] = []; reports: RadiologyReport[] = []; worklist: RadiologyOrder[] = [];
  patients: Patient[] = []; doctors: Doctor[] = [];
  selectedOrder: RadiologyOrder | null = null; selectedReport: RadiologyReport | null = null;
  verification: RadiologyVerification | null = null;
  loading = false; workLoading = false; busy = false; failed = false; workFailed = false; workLoaded = false;
  lookupsFailed = false; uncertain = false; message = ''; notice = '';
  orderQuery = ''; orderPage = 1; reportQuery = ''; reportPage = 1; workQuery = ''; workPage = 1;
  patientId = ''; exam = ''; indication = ''; priority: RadiologyPriority = 0; dicomStudyId = ''; radiologistId = '';
  editingOrderId: string | null = null;
  reportMode: 'create' | 'edit' | 'amend' | null = null;
  reportId = ''; reportOrderId = ''; findings = ''; impression = ''; recommendation = ''; critical = false;

  constructor(public readonly auth: AuthService, private readonly api: RadiologyService,
    private readonly telecare: TelecareService, private readonly changeDetector: ChangeDetectorRef) {}

  get blocked(): boolean { return this.loading || this.workLoading || this.busy || this.failed || this.uncertain; }
  ngOnInit(): void { this.load(); if (this.auth.session()?.role === 'Doctor') this.loadLookups(); }
  load(notice = ''): void {
    if (this.loading || this.workLoading || this.busy) return;
    this.loading = true; this.failed = false; this.message = ''; this.notice = notice;
    this.selectedOrder = null; this.selectedReport = null; this.verification = null;
    this.worklist = []; this.workLoaded = false; this.workFailed = false;
    this.resetOrderForm(); this.resetReportForm();
    forkJoin({ orders: this.api.orders(), reports: this.api.reports() }).subscribe({
      next: result => {
        this.orders = result.orders; this.reports = result.reports; this.loading = false; this.uncertain = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.orders = []; this.reports = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  loadLookups(): void {
    this.lookupsFailed = false;
    forkJoin({ patients: this.telecare.patients(), doctors: this.telecare.doctors() }).subscribe({
      next: result => { this.patients = result.patients; this.doctors = result.doctors; this.changeDetector.markForCheck(); },
      error: () => { this.patients = []; this.doctors = []; this.lookupsFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  loadWorklist(): void {
    if (this.blocked || this.auth.session()?.role !== 'Doctor') return;
    this.workLoading = true; this.workFailed = false; this.workLoaded = false;
    this.api.worklist().subscribe({
      next: items => { this.worklist = items; this.workLoaded = true; this.workLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.worklist = []; this.workFailed = true; this.workLoading = false; this.changeDetector.markForCheck(); }
    });
  }
  orderStatus(value: number): string { return ['İstendi', 'Atandı', 'İnceleniyor', 'Tamamlandı', 'İptal edildi'][value] ?? `Bilinmeyen: ${value}`; }
  reportStatus(value: number): string { return ['Taslak', 'Ön rapor', 'Nihai', 'Düzeltilmiş (imzasız)'][value] ?? `Bilinmeyen: ${value}`; }
  priorityLabel(value: number): string { return ['Rutin', 'Acil', 'Kritik'][value] ?? `Bilinmeyen: ${value}`; }
  isOrderingDoctor(order: RadiologyOrder): boolean { return this.auth.session()?.role === 'Doctor' && this.auth.session()?.userId === order.orderingDoctorId; }
  isAssignedDoctor(order: RadiologyOrder): boolean { return this.auth.session()?.role === 'Doctor' && this.auth.session()?.userId === order.assignedRadiologistId; }
  isReportOwner(report: RadiologyReport): boolean { return this.auth.session()?.role === 'Doctor' && this.auth.session()?.userId === report.radiologistId; }
  canViewOrder(order: RadiologyOrder): boolean { return this.isOrderingDoctor(order) || this.isAssignedDoctor(order); }
  canAcknowledge(report: RadiologyReport): boolean {
    return report.status === 2 && report.isCriticalResult && this.orders.some(item => item.id === report.radiologyOrderId && this.isOrderingDoctor(item));
  }
  openOrder(id: string): void {
    if (this.blocked) return;
    this.busy = true; this.selectedOrder = null; this.resetOrderForm(); this.resetReportForm(); this.message = '';
    this.api.order(id).subscribe({
      next: order => { this.selectedOrder = order; this.radiologistId = order.assignedRadiologistId ?? ''; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.message = 'İstek ayrıntıları yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  openReport(id: string): void {
    if (this.blocked) return;
    this.busy = true; this.selectedReport = null; this.verification = null; this.resetReportForm(); this.message = '';
    this.api.report(id).subscribe({
      next: report => { this.selectedReport = report; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.message = 'Rapor ayrıntıları yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  editOrder(item: RadiologyOrder): void {
    if (!this.isOrderingDoctor(item) || this.blocked) return;
    this.editingOrderId = item.id; this.exam = item.requestedExam; this.indication = item.clinicalIndication;
    this.priority = item.priority; this.dicomStudyId = item.dicomStudyId ?? '';
  }
  resetOrderForm(): void { this.editingOrderId = null; this.patientId = ''; this.exam = ''; this.indication = ''; this.priority = 0; this.dicomStudyId = ''; }
  saveOrder(): void {
    if (this.blocked) return;
    if (!this.exam.trim() || !this.indication.trim() || (!this.editingOrderId && !this.patientId)) {
      this.message = 'Hasta, tetkik ve klinik endikasyonu kontrol edin.'; return;
    }
    const request: RadiologyOrderRequest = { requestedExam: this.exam.trim(), clinicalIndication: this.indication.trim(),
      priority: this.priority, dicomStudyId: this.dicomStudyId.trim() || null };
    const operation = this.editingOrderId ? this.api.updateOrder(this.editingOrderId, request) : this.api.createOrder(this.patientId, request);
    this.mutate(operation);
  }
  assign(item: RadiologyOrder): void {
    if (this.blocked || !this.isOrderingDoctor(item) || !this.doctors.some(doctor => doctor.id === this.radiologistId)) return;
    this.mutate(this.api.assignOrder(item.id, this.radiologistId));
  }
  startOrder(item: RadiologyOrder): void {
    if (!this.blocked && this.isAssignedDoctor(item)) this.mutate(this.api.startOrder(item.id));
  }
  async cancelOrder(item: RadiologyOrder): Promise<void> {
    if (this.blocked || !this.isOrderingDoctor(item)) return;
    if (await this.confirm('İstek iptal edilsin mi?', 'Raporu olan istekler iptal edilemez.') && !this.blocked && this.selectedOrder?.id === item.id)
      this.mutate(this.api.cancelOrder(item.id));
  }
  async completeOrder(item: RadiologyOrder): Promise<void> {
    if (this.blocked || !this.isAssignedDoctor(item) || item.status !== 2) return;
    if (await this.confirm('İstek tamamlansın mı?', 'Ön veya nihai rapor bulunmalıdır.') && !this.blocked && this.selectedOrder?.id === item.id)
      this.mutate(this.api.completeOrder(item.id));
  }
  newReport(item: RadiologyOrder): void {
    if (this.blocked || !this.isAssignedDoctor(item) || (item.status !== 1 && item.status !== 2)) return;
    this.resetReportForm(); this.reportMode = 'create'; this.reportOrderId = item.id;
  }
  editReport(report: RadiologyReport, amend: boolean): void {
    if (this.blocked || !this.isReportOwner(report)) return;
    this.reportMode = amend ? 'amend' : 'edit'; this.reportId = report.id; this.reportOrderId = report.radiologyOrderId;
    this.findings = report.findings; this.impression = report.impression; this.recommendation = report.recommendation ?? ''; this.critical = report.isCriticalResult;
  }
  resetReportForm(): void {
    this.reportMode = null; this.reportId = ''; this.reportOrderId = ''; this.findings = ''; this.impression = ''; this.recommendation = ''; this.critical = false;
  }
  saveReport(): void {
    if (this.blocked || !this.reportMode) return;
    if (!this.findings.trim() || !this.impression.trim()) { this.message = 'Bulgular ve sonuç gereklidir.'; return; }
    const request: RadiologyReportRequest = { findings: this.findings.trim(), impression: this.impression.trim(),
      recommendation: this.recommendation.trim() || null, isCriticalResult: this.critical };
    if (this.reportMode === 'create') this.mutate(this.api.createReport(this.reportOrderId, request));
    else if (this.reportMode === 'edit') this.mutate(this.api.updateReport(this.reportId, request));
    else this.mutate(this.api.amendReport(this.reportId, { findings: request.findings, impression: request.impression, recommendation: request.recommendation }));
  }
  preliminary(report: RadiologyReport): void {
    if (!this.blocked && this.isReportOwner(report)) this.mutate(this.api.submitPreliminary(report.id));
  }
  async deleteReport(report: RadiologyReport): Promise<void> {
    if (this.blocked || !this.isReportOwner(report)) return;
    if (await this.confirm('Taslak silinsin mi?', 'Yalnızca imzasız taslaklar silinebilir.') && !this.blocked && this.selectedReport?.id === report.id)
      this.mutate(this.api.deleteReport(report.id));
  }
  async sign(report: RadiologyReport): Promise<void> {
    if (this.blocked || !this.isReportOwner(report)) return;
    if (await this.confirm('Rapor imzalansın mı?', 'Bu işlem sunucu bütünlük kaydı oluşturur; resmi elektronik imza değildir.') && !this.blocked && this.selectedReport?.id === report.id)
      this.mutate(this.api.signReport(report.id));
  }
  verify(report: RadiologyReport): void {
    if (this.blocked) return;
    this.busy = true; this.verification = null; this.message = '';
    this.api.verifyReport(report.id).subscribe({
      next: result => { this.verification = result; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.message = 'Bütünlük kontrolü yapılamadı.'; this.changeDetector.markForCheck(); }
    });
  }
  async acknowledge(report: RadiologyReport): Promise<void> {
    if (this.blocked || !this.canAcknowledge(report)) return;
    if (await this.confirm('Kritik sonuç görüldü olarak kaydedilsin mi?', 'Bu işlem yalnızca uygulama içi onay kaydeder.') && !this.blocked && this.selectedReport?.id === report.id)
      this.mutate(this.api.acknowledgeCritical(report.id), 'Kritik sonuç için uygulama içi onay kaydedildi; bildirim teslimi doğrulanmadı.');
  }
  private async confirm(title: string, text: string): Promise<boolean> {
    const result = await Swal.fire({ title, text, icon: 'warning', showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç' });
    return result.isConfirmed;
  }
  private mutate(operation: Observable<unknown>, notice = 'İşlem kaydedildi.'): void {
    if (this.blocked) return;
    this.busy = true; this.message = ''; this.notice = '';
    operation.subscribe({
      next: () => { this.busy = false; this.load(notice); },
      error: () => {
        this.busy = false; this.uncertain = true; this.message = 'İşlem başarısız oldu veya sonucu alınamadı.';
        this.changeDetector.markForCheck();
      }
    });
  }
}

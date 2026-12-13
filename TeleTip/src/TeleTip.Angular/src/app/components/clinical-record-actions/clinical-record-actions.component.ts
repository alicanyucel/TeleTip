import { ChangeDetectorRef, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AiAnalysis, Device, HealthMeasurement, MedicalReport, Prescription } from '../../models/telecare.model';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';

export type ClinicalRecord =
  | { kind: 'devices'; value: Device }
  | { kind: 'measurements'; value: HealthMeasurement }
  | { kind: 'prescriptions'; value: Prescription }
  | { kind: 'reports'; value: MedicalReport }
  | { kind: 'analyses'; value: AiAnalysis };

@Component({
  selector: 'app-clinical-record-actions',
  imports: [FormsModule],
  template: `
    <div class="toolbar">
      <button type="button" [disabled]="busy || deviceUncertain" (click)="edit()">Düzenle</button>
      <button type="button" [disabled]="busy || deviceUncertain" (click)="remove()">Kaydı sil</button>
    </div>
    @if (deviceUncertain) {
      <p role="alert">İşlem sonucu doğrulanamadı. Tekrar denemeden önce listeyi yenileyip kontrol edin.
        <button type="button" (click)="changed.emit()">Listeyi yenile</button>
      </p>
    }
    @if (device; as item) {
      <form class="form-card" #deviceForm="ngForm" (ngSubmit)="deviceForm.valid && saveDevice()">
        <label>Cihaz adı<input name="name" [(ngModel)]="item.name" maxlength="150" required></label>
        <label>Seri numarası<input name="serialNumber" [(ngModel)]="item.serialNumber" maxlength="150" required></label>
        <label>Cihaz türü<select name="deviceType" [(ngModel)]="item.type">
          <option [ngValue]="0">Akıllı saat</option><option [ngValue]="1">Tansiyon ölçer</option><option [ngValue]="2">Şeker ölçer</option>
        </select></label>
        <button type="submit" [disabled]="busy || deviceUncertain || deviceForm.invalid">Kaydet</button>
        <button type="button" (click)="cancel()" [disabled]="busy">Vazgeç</button>
      </form>
    }
    @if (measurement; as item) {
      <form class="form-card" #measurementForm="ngForm" (ngSubmit)="measurementForm.valid && saveMeasurement()">
        <label>Tür<select name="type" [(ngModel)]="item.type">
          <option [ngValue]="0">Nabız</option><option [ngValue]="1">Tansiyon</option><option [ngValue]="2">Kan şekeri</option>
          <option [ngValue]="3">Oksijen satürasyonu</option><option [ngValue]="4">Vücut sıcaklığı</option><option [ngValue]="5">Adım</option>
        </select></label>
        <label>Değer<input type="number" min="0" name="value" [(ngModel)]="item.value" required></label>
        <label>Birim<input name="unit" [(ngModel)]="item.unit" required></label>
        <label>Ölçüm zamanı<input type="datetime-local" step="0.001" name="measuredAt" [(ngModel)]="measuredAt" required></label>
        <button type="submit" [disabled]="busy || measurementForm.invalid">Kaydet</button>
        <button type="button" (click)="cancel()">Vazgeç</button>
      </form>
    }
    @if (prescription; as item) {
      <form class="form-card" #prescriptionForm="ngForm" (ngSubmit)="prescriptionForm.valid && savePrescription()">
        <p>Değişiklik mevcut bütünlük imzasını kaldırır.</p>
        <label>İlaç<input name="medication" [(ngModel)]="item.medicationName" required></label>
        <label>Doz<input name="dosage" [(ngModel)]="item.dosage" required></label>
        <label>Talimat<textarea name="instructions" [(ngModel)]="item.instructions" required></textarea></label>
        <label>Geçerlilik bitişi<input type="datetime-local" step="0.001" name="expiresAt" [(ngModel)]="expiresAt"></label>
        <button type="submit" [disabled]="busy || prescriptionForm.invalid">Kaydet</button>
        <button type="button" (click)="cancel()">Vazgeç</button>
      </form>
    }
    @if (report; as item) {
      <form class="form-card" #reportForm="ngForm" (ngSubmit)="reportForm.valid && saveReport()">
        <p>Değişiklik mevcut bütünlük imzasını kaldırır.</p>
        <label>Başlık<input name="title" [(ngModel)]="item.title" required></label>
        <label>İçerik<textarea name="content" [(ngModel)]="item.content" required></textarea></label>
        <button type="submit" [disabled]="busy || reportForm.invalid">Kaydet</button>
        <button type="button" (click)="cancel()">Vazgeç</button>
      </form>
    }
    @if (analysis; as item) {
      <form class="form-card" #analysisForm="ngForm" (ngSubmit)="analysisForm.valid && saveAnalysis()">
        <label>Analiz türü<select name="type" [(ngModel)]="item.type">
          @for (label of analysisTypes; track $index) { <option [ngValue]="$index">{{ label }}</option> }
        </select></label>
        <label>Sonuç<textarea name="result" [(ngModel)]="item.analysisResult" required></textarea></label>
        <label>Risk puanı (0–1)<input type="number" min="0" max="1" step="any" name="riskScore" [(ngModel)]="item.riskScore"></label>
        <button type="submit" [disabled]="busy || analysisForm.invalid">Kaydet</button>
        <button type="button" (click)="cancel()">Vazgeç</button>
      </form>
    }
  `
})
export class ClinicalRecordActionsComponent {
  @Input({ required: true }) record!: ClinicalRecord;
  @Output() changed = new EventEmitter<void>();
  readonly analysisTypes = [
    'Genel', 'Risk tespiti', 'Doktor uyarısı', 'Klinik devir', 'Sade açıklama', 'Belirti zaman çizelgesi',
    'Görüşme soruları', 'Ekip toplantı özeti', 'DICOM meta veri incelemesi', 'SOAP ön görüşme özeti',
    'Uzmanlık yönlendirmesi', 'Kültürel belirti yorumu', 'Doktor notu çevirisi', 'Beslenme ve uyku incelemesi'
  ];
  measurement: HealthMeasurement | null = null;
  device: Device | null = null;
  prescription: Prescription | null = null;
  report: MedicalReport | null = null;
  analysis: AiAnalysis | null = null;
  measuredAt = '';
  expiresAt = '';
  private originalMeasuredAt = '';
  private originalExpiresAt = '';
  busy = false;
  deviceUncertain = false;

  constructor(private readonly api: TelecareMutationsService, private readonly toastr: ToastrService, private readonly changeDetector: ChangeDetectorRef) {}

  edit(): void {
    this.cancel();
    switch (this.record.kind) {
      case 'devices': this.device = { ...this.record.value }; break;
      case 'measurements':
        this.measurement = { ...this.record.value };
        this.measuredAt = this.localDate(this.record.value.measuredAt);
        this.originalMeasuredAt = this.measuredAt;
        break;
      case 'prescriptions':
        this.prescription = { ...this.record.value };
        this.expiresAt = this.record.value.expiresAt ? this.localDate(this.record.value.expiresAt) : '';
        this.originalExpiresAt = this.expiresAt;
        break;
      case 'reports': this.report = { ...this.record.value }; break;
      case 'analyses': this.analysis = { ...this.record.value }; break;
    }
  }
  cancel(): void { this.device = null; this.measurement = null; this.prescription = null; this.report = null; this.analysis = null; }
  saveDevice(): void {
    if (!this.device || this.busy || this.deviceUncertain) return;
    const item = this.device;
    if (!item.name.trim() || !item.serialNumber.trim() || ![0, 1, 2].includes(item.type)) {
      this.toastr.error('Geçerli cihaz adı, seri numarası ve türü girin.');
      return;
    }
    this.busy = true;
    this.api.update('devices', item.id, { name: item.name.trim(), serialNumber: item.serialNumber.trim(), type: item.type })
      .subscribe({ next: () => this.saved(), error: () => this.deviceFailed() });
  }
  saveMeasurement(): void {
    if (!this.measurement || this.busy) return;
    const item = this.measurement;
    const date = new Date(this.measuredAt);
    if (!this.measuredAt || !Number.isFinite(date.getTime()) || !Number.isFinite(item.value) || item.value < 0 || !item.unit.trim()) {
      this.toastr.error('Geçerli bir ölçüm değeri, birim ve tarih girin.');
      return;
    }
    this.busy = true;
    this.api.update('measurements', item.id, { type: item.type, value: item.value, unit: item.unit.trim(), measuredAt: this.measuredAt === this.originalMeasuredAt ? item.measuredAt : date.toISOString(), deviceId: item.deviceId }).subscribe({
      next: () => this.saved(), error: () => this.failed()
    });
  }
  savePrescription(): void {
    if (!this.prescription || this.busy) return;
    const item = this.prescription;
    const date = this.expiresAt ? new Date(this.expiresAt) : null;
    if (!item.medicationName.trim() || !item.dosage.trim() || !item.instructions.trim() || (date && !Number.isFinite(date.getTime()))) {
      this.toastr.error('Geçerli reçete bilgileri girin.'); return;
    }
    this.busy = true;
    this.api.update('prescriptions', item.id, {
      medicationName: item.medicationName.trim(), dosage: item.dosage.trim(),
      instructions: item.instructions.trim(), expiresAt: date ? (this.expiresAt === this.originalExpiresAt ? item.expiresAt : date.toISOString()) : null
    }).subscribe({ next: () => this.saved(), error: () => this.failed() });
  }
  saveReport(): void {
    if (!this.report || this.busy) return;
    const item = this.report;
    if (!item.title.trim() || !item.content.trim()) { this.toastr.error('Başlık ve içerik gereklidir.'); return; }
    this.busy = true;
    this.api.update('reports', item.id, { title: item.title.trim(), content: item.content.trim() })
      .subscribe({ next: () => this.saved(), error: () => this.failed() });
  }
  saveAnalysis(): void {
    if (!this.analysis || this.busy) return;
    const item = this.analysis;
    if (!item.analysisResult.trim() || (item.riskScore !== null && (!Number.isFinite(item.riskScore) || item.riskScore < 0 || item.riskScore > 1))) {
      this.toastr.error('Analiz sonucu ve 0 ile 1 arasında bir risk puanı girin.'); return;
    }
    this.busy = true;
    this.api.update('analyses', item.id, { type: item.type, analysisResult: item.analysisResult.trim(), riskScore: item.riskScore })
      .subscribe({ next: () => this.saved(), error: () => this.failed() });
  }
  async remove(): Promise<void> {
    if (this.busy || this.deviceUncertain) return;
    const text = this.record.kind === 'devices'
      ? 'Cihaz kaydı arşivlenir. Bu işlem fiziksel cihazı kapatmaz veya veri göndermesini durdurduğunu garanti etmez.'
      : 'Kayıt pasife alınır.';
    const result = await Swal.fire({ title: 'Kayıt silinsin mi?', text, icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy || this.deviceUncertain) return;
    this.busy = true;
    this.api.delete(this.record.kind, this.record.value.id).subscribe({
      next: () => this.saved(), error: () => this.record.kind === 'devices' ? this.deviceFailed() : this.failed()
    });
  }
  private saved(): void {
    this.busy = false; this.cancel(); this.toastr.success('Kayıt güncellendi.'); this.changed.emit(); this.changeDetector.markForCheck();
  }
  private failed(): void { this.busy = false; this.changeDetector.markForCheck(); }
  private deviceFailed(): void { this.deviceUncertain = true; this.failed(); }
  private localDate(value: string): string {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 23);
  }
}

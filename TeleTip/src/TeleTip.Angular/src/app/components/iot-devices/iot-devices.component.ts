import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { HealthMeasurement, Patient } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { IoTDevice, IoTDeviceDetails, IoTService } from '../../services/iot.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';

@Component({
  selector: 'app-iot-devices',
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, TranslatePipe],
  template: `
    <a routerLink="/dashboard">â† {{ 'Genel bakÄ±ÅŸ' | t }}</a>
    <h1>{{ 'IoT cihazlarÄ±' | t }}</h1>
    @if (failed) { <p role="alert">{{ 'Cihazlar yÃ¼klenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (patientsFailed) { <p role="alert">{{ 'Hasta listesi yÃ¼klenemedi.' | t }} <button type="button" (click)="loadPatients()">{{ 'Tekrar dene' | t }}</button></p> }
    <form class="form-card" #deviceForm="ngForm" (ngSubmit)="deviceForm.valid && save()">
      <h2>{{ (editingId ? 'CihazÄ± dÃ¼zenle' : 'Cihaz kaydet') | t }}</h2>
      @if ((auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') && !editingId) {
        <label>{{ 'Hasta' | t }}<select name="patientId" [(ngModel)]="patientId" required>
          <option value="">{{ 'Hasta seÃ§in' | t }}</option>
          @for (patient of patients; track patient.id) {
            <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option>
          }
        </select></label>
      }
      <label>{{ 'Cihaz adÄ±' | t }}<input name="name" [(ngModel)]="form.name" maxlength="150" required></label>
      <label>{{ 'Seri numarasÄ±' | t }}<input name="serialNumber" [(ngModel)]="form.serialNumber" maxlength="150" required></label>
      <label>{{ 'Cihaz tÃ¼rÃ¼' | t }}<select name="type" [(ngModel)]="form.type">
        <option [ngValue]="0">{{ 'AkÄ±llÄ± saat' | t }}</option><option [ngValue]="1">{{ 'Tansiyon Ã¶lÃ§er' | t }}</option><option [ngValue]="2">{{ 'Åeker Ã¶lÃ§er' | t }}</option>
      </select></label>
      <button type="submit" class="primary" [disabled]="deviceForm.invalid || saving || ((auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') && !editingId && patientsFailed)">{{ 'Kaydet' | t }}</button>
      @if (editingId) { <button type="button" (click)="resetForm()">{{ 'VazgeÃ§' | t }}</button> }
    </form>
    @if (loading) { <p>{{ 'Cihazlar yÃ¼kleniyorâ€¦' | t }}</p> }
    @if (!loading && !failed && devices.length === 0) { <p>{{ 'Cihaz bulunamadÄ±.' | t }}</p> }
    <app-search-box [label]="'Cihazlarda ara' | t" [(query)]="deviceQuery" [(page)]="devicePage" [paginate]="true"
      [count]="(devices | search:deviceQuery:['name', 'serialNumber']).length" />
    @for (device of (devices | search:deviceQuery:['name', 'serialNumber'] | paginate:devicePage); track device.id) {
      <article class="card list-item">
        <strong>{{ device.name }}</strong>
        <span>{{ device.serialNumber }} Â· {{ deviceTypes[device.type] ? (deviceTypes[device.type] | t) : device.type }} Â· {{ (device.isActive ? 'Aktif' : 'Pasif') | t }}</span>
        <div class="toolbar">
          <button type="button" (click)="select(device)">{{ 'Ã–lÃ§Ã¼mler' | t }}</button>
          @if (device.isActive) {
            <button type="button" (click)="edit(device)">{{ 'DÃ¼zenle' | t }}</button>
            <button type="button" [disabled]="saving" (click)="remove(device)">{{ 'CihazÄ± sil' | t }}</button>
          }
        </div>
      </article>
    }
    @if (selected; as device) {
      <section>
        <h2>{{ device.name }} {{ 'Ã¶lÃ§Ã¼mleri' | t }}</h2>
        @if (measurementsFailed) { <p role="alert">{{ 'Ã–lÃ§Ã¼mler yÃ¼klenemedi.' | t }} <button type="button" (click)="loadMeasurements()">{{ 'Tekrar dene' | t }}</button></p> }
        @if (device.isActive) {
          <form class="form-card" #measurementForm="ngForm" (ngSubmit)="measurementForm.valid && addMeasurement()">
            <label>{{ 'Ã–lÃ§Ã¼m tÃ¼rÃ¼' | t }}<select name="measurementType" [(ngModel)]="measurementType">
              <option [ngValue]="0">{{ 'NabÄ±z' | t }}</option><option [ngValue]="1">{{ 'Tansiyon' | t }}</option><option [ngValue]="2">{{ 'Kan ÅŸekeri' | t }}</option>
              <option [ngValue]="3">{{ 'Oksijen satÃ¼rasyonu' | t }}</option><option [ngValue]="4">{{ 'VÃ¼cut sÄ±caklÄ±ÄŸÄ±' | t }}</option><option [ngValue]="5">{{ 'AdÄ±m' | t }}</option>
            </select></label>
            <label>{{ 'DeÄŸer' | t }}<input type="number" name="value" [(ngModel)]="measurementValue" min="0" required></label>
            <label>{{ 'Birim' | t }}<input name="unit" [(ngModel)]="unit" maxlength="30" required></label>
            <label>{{ 'Ã–lÃ§Ã¼m zamanÄ±' | t }}<input type="datetime-local" name="measuredAt" [(ngModel)]="measuredAt" required></label>
            <button type="submit" class="primary" [disabled]="measurementForm.invalid || saving">{{ 'Ã–lÃ§Ã¼mÃ¼ kaydet' | t }}</button>
          </form>
        }
        @if (!measurementsFailed && measurements.length === 0) { <p>{{ 'Ã–lÃ§Ã¼m bulunamadÄ±.' | t }}</p> }
        <app-search-box [label]="'Ã–lÃ§Ã¼mlerde ara' | t" [(query)]="measurementQuery" [pageOnly]="true"
          [count]="(measurements | search:measurementQuery:['value', 'unit']).length" />
        @for (item of (measurements | search:measurementQuery:['value', 'unit']); track item.id) {
          <article class="card list-item">
            <span>{{ measurementTypes[item.type] ? (measurementTypes[item.type] | t) : item.type }}: {{ item.value }} {{ item.unit }}</span>
            <time>{{ item.measuredAt | date:'dd.MM.yyyy HH:mm' }}</time>
          </article>
        }
        <div class="toolbar">
          <button type="button" [disabled]="page <= 1" (click)="page = page - 1; loadMeasurements()">{{ 'Ã–nceki' | t }}</button>
          <span>{{ 'Sayfa' | t }} {{ page }} Â· {{ total }} {{ 'Ã¶lÃ§Ã¼m' | t }}</span>
          <button type="button" [disabled]="page * pageSize >= total" (click)="page = page + 1; loadMeasurements()">{{ 'Sonraki' | t }}</button>
        </div>
      </section>
    }
  `
})
export class IoTDevicesComponent implements OnInit {
  readonly deviceTypes = ['AkÄ±llÄ± saat', 'Tansiyon Ã¶lÃ§er', 'Åeker Ã¶lÃ§er'];
  readonly measurementTypes = ['NabÄ±z', 'Tansiyon', 'Kan ÅŸekeri', 'Oksijen satÃ¼rasyonu', 'VÃ¼cut sÄ±caklÄ±ÄŸÄ±', 'AdÄ±m'];
  devices: IoTDevice[] = [];
  deviceQuery = '';
  devicePage = 1;
  measurementQuery = '';
  patients: Patient[] = [];
  selected: IoTDevice | null = null;
  measurements: HealthMeasurement[] = [];
  form: IoTDeviceDetails = { name: '', serialNumber: '', type: 0 };
  patientId = '';
  editingId: string | null = null;
  measurementType = 0;
  measurementValue: number | null = null;
  unit = '';
  measuredAt = '';
  page = 1;
  pageSize = 50;
  total = 0;
  loading = false;
  failed = false;
  patientsFailed = false;
  measurementsFailed = false;
  saving = false;

  constructor(
    public readonly auth: AuthService,
    private readonly api: IoTService,
    private readonly telecare: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService,
  ) {}

  ngOnInit(): void {
    this.patientId = this.auth.session()?.role === 'Patient' ? this.auth.session()?.userId ?? '' : '';
    this.load();
    if (this.auth.session()?.role === 'Doctor' || this.auth.session()?.role === 'Admin') this.loadPatients();
  }
  load(): void {
    this.loading = true; this.failed = false;
    this.api.list().subscribe({
      next: items => { this.devices = items; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  loadPatients(): void {
    this.patientsFailed = false;
    this.telecare.patients().subscribe({
      next: items => { this.patients = items; this.changeDetector.markForCheck(); },
      error: () => { this.patientsFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  edit(device: IoTDevice): void {
    this.editingId = device.id;
    this.form = { name: device.name, serialNumber: device.serialNumber, type: device.type };
  }
  resetForm(): void { this.editingId = null; this.form = { name: '', serialNumber: '', type: 0 }; }
  save(): void {
    const form = { ...this.form, name: this.form.name.trim(), serialNumber: this.form.serialNumber.trim() };
    if (!form.name || !form.serialNumber || (!this.editingId && !this.patientId)) {
      this.toastr.error(this.language.translate('Hasta, cihaz adÄ± ve seri numarasÄ± gereklidir.'));
      return;
    }
    const request = this.editingId ? this.api.update(this.editingId, form) : this.api.create({ ...form, patientId: this.patientId });
    this.mutate(request, 'Cihaz kaydedildi.', () => { this.resetForm(); this.selected = null; this.load(); });
  }
  async remove(device: IoTDevice): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Cihaz silinsin mi?'), text: this.language.translate('Cihaz devre dÄ±ÅŸÄ± bÄ±rakÄ±lÄ±r.'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Sil'), cancelButtonText: this.language.translate('VazgeÃ§') });
    if (!result.isConfirmed || this.saving) return;
    this.mutate(this.api.delete(device.id), 'Cihaz silindi.', () => {
      if (this.selected?.id === device.id) this.selected = null;
      if (this.editingId === device.id) this.resetForm();
      this.load();
    });
  }
  select(device: IoTDevice): void { this.selected = device; this.page = 1; this.measurements = []; this.loadMeasurements(); }
  loadMeasurements(): void {
    const id = this.selected?.id;
    if (!id) return;
    const page = this.page;
    this.measurementsFailed = false;
    this.api.measurements(id, page, this.pageSize).subscribe({
      next: result => {
        if (this.selected?.id !== id || this.page !== page) return;
        this.measurements = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.changeDetector.markForCheck();
      },
      error: () => {
        if (this.selected?.id !== id || this.page !== page) return;
        this.measurementsFailed = true; this.changeDetector.markForCheck();
      }
    });
  }
  addMeasurement(): void {
    const date = new Date(this.measuredAt);
    if (!this.selected || this.measurementValue === null || !Number.isFinite(this.measurementValue) ||
        this.measurementValue < 0 || !this.unit.trim() || !Number.isFinite(date.getTime())) {
      this.toastr.error(this.language.translate('GeÃ§erli bir deÄŸer, birim ve Ã¶lÃ§Ã¼m zamanÄ± girin.'));
      return;
    }
    const id = this.selected.id;
    this.mutate(this.api.createMeasurement(id, {
      type: this.measurementType, value: this.measurementValue, unit: this.unit.trim(), measuredAt: date.toISOString()
    }), 'Ã–lÃ§Ã¼m kaydedildi.', () => {
      this.measurementValue = null; this.unit = ''; this.measuredAt = '';
      if (this.selected?.id === id) { this.page = 1; this.loadMeasurements(); }
    });
  }
  private mutate(request: Observable<unknown>, message: string, success: () => void): void {
    if (this.saving) return;
    this.saving = true;
    request.subscribe({
      next: () => { this.saving = false; this.toastr.success(this.language.translate(message)); success(); this.changeDetector.markForCheck(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

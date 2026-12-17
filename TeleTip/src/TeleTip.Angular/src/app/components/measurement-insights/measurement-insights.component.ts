import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import { HealthMeasurement, Page, Patient } from '../../models/telecare.model';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchPipe } from '../../pipe/search.pipe';
import { AuthService } from '../../services/auth.service';
import { MeasurementCalendarDay, MeasurementComparison, MeasurementCoverage, MeasurementDevice, MeasurementExtrema, MeasurementInsightsService, MeasurementRange, MeasurementSummaryRow, MeasurementTrend, MeasurementTypeUnit, MeasurementVariability } from '../../services/measurement-insights.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';

type InsightsView = 'summary' | 'daily' | 'weekly' | 'monthly' | 'calendar' | 'coverage' | 'latest' | 'today' | 'range' | 'recent' | 'devices' | 'device' | 'detail' | 'compare';

@Component({
  selector: 'app-measurement-insights',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, TranslatePipe],
  template: `
    <a routerLink="/dashboard">← {{ 'Genel bakış' | t }}</a>
    <h1>{{ 'Ölçüm analizi' | t }}</h1>
    <p>{{ 'Bu veriler kayıtlı ölçümlerin betimleyici özetidir; tanı, tedavi önerisi veya acil durum değerlendirmesi değildir.' | t }}</p>
    @if (auth.session()?.role === 'Doctor') {
      <label>{{ 'Hasta' | t }}<select [(ngModel)]="patientId" (ngModelChange)="patientChanged()" [disabled]="loading">
        <option value="">{{ 'Hasta seçin' | t }}</option>
        @for (patient of patients; track patient.id) { <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option> }
      </select></label>
      @if (patientsFailed) { <p role="alert">{{ 'Hasta listesi yüklenemedi.' | t }} <button type="button" (click)="loadPatients()">{{ 'Tekrar dene' | t }}</button></p> }
    }
    @if (patientId) {
      <section class="form-card">
        <label>{{ 'Başlangıç' | t }}<input type="datetime-local" [(ngModel)]="from" (ngModelChange)="loaded = false" [disabled]="loading"></label>
        <label>{{ 'Bitiş' | t }}<input type="datetime-local" [(ngModel)]="to" (ngModelChange)="loaded = false" [disabled]="loading"></label>
        <p>{{ 'Yerel saatle girin; en fazla 90 gün. Takvim günleri UTC olarak gruplanır.' | t }}</p>
        <label>{{ 'Ölçüm türü' | t }}<select [(ngModel)]="type" (ngModelChange)="loaded = false" [disabled]="loading">
          <option [ngValue]="null">{{ 'Tüm türler' | t }}</option>
          @for (label of labels; track $index) { <option [ngValue]="$index">{{ label | t }}</option> }
        </select></label>
        <label>{{ 'Görünüm' | t }}<select [(ngModel)]="view" (ngModelChange)="loaded = false" [disabled]="loading">
          <option value="summary">{{ 'Özet' | t }}</option><option value="daily">{{ 'Günlük eğilim' | t }}</option>
          <option value="weekly">{{ 'Haftalık eğilim' | t }}</option><option value="monthly">{{ 'Aylık eğilim' | t }}</option>
          <option value="calendar">{{ 'Takvim' | t }}</option><option value="coverage">{{ 'Veri kapsamı' | t }}</option>
          <option value="latest">{{ 'Her türün son ölçümü' | t }}</option><option value="today">{{ 'Bugün (UTC)' | t }}</option>
          <option value="range">{{ 'Tarih aralığı kayıtları' | t }}</option><option value="recent">{{ 'Son kayıtlar' | t }}</option>
          <option value="devices">{{ 'Cihaz özeti' | t }}</option><option value="device">{{ 'Cihaz ölçümleri' | t }}</option>
          <option value="detail">{{ 'Tür ayrıntıları' | t }}</option><option value="compare">{{ 'İki dönem karşılaştırması' | t }}</option>
        </select></label>
        @if (view === 'device') { <label>{{ 'Cihaz numarası' | t }}<input [(ngModel)]="deviceId" (ngModelChange)="loaded = false" [disabled]="loading"></label> }
        @if (view === 'compare') {
          <label>{{ 'İkinci dönem başlangıcı' | t }}<input type="datetime-local" [(ngModel)]="secondFrom" (ngModelChange)="loaded = false" [disabled]="loading"></label>
          <label>{{ 'İkinci dönem bitişi' | t }}<input type="datetime-local" [(ngModel)]="secondTo" (ngModelChange)="loaded = false" [disabled]="loading"></label>
        }
        <button type="button" (click)="load(1)" [disabled]="loading">{{ 'Getir' | t }}</button>
      </section>
      @if (loading) { <p>{{ 'Ölçümler yükleniyor…' | t }}</p> }
      @if (error) { <p role="alert">{{ error | t }}</p> }
      @if (loaded) {
        <p>{{ 'Sonuç' | t }}: {{ viewLabel(loadedView) }}</p>
        @if (disclaimer) { <p>{{ disclaimer }}</p> }
        @if (loadedView === 'summary') {
          <app-search-box [(query)]="query" [(page)]="clientPage" [paginate]="true" [count]="(summary | search:query:['type', 'unit']).length" />
          @for (row of (summary | search:query:['type', 'unit'] | paginate:clientPage); track $index) {
            <p>{{ typeLabel(row.type) }} · {{ row.unit }} · {{ row.count }} {{ 'kayıt' | t }} · {{ 'Ort.' | t }} {{ row.average | number:'1.0-2' }} · Min {{ row.minimum }} · {{ 'Maks' | t }} {{ row.maximum }}</p>
          }
        }
        @if (loadedView === 'daily' || loadedView === 'weekly' || loadedView === 'monthly') {
          <app-search-box [(query)]="query" [(page)]="clientPage" [paginate]="true" [count]="(trends | search:query:['periodUtc', 'type', 'unit']).length" />
          @for (row of (trends | search:query:['periodUtc', 'type', 'unit'] | paginate:clientPage); track $index) {
            <p>{{ row.periodUtc | date:'dd.MM.yyyy':'UTC' }} (UTC) · {{ typeLabel(row.type) }} · {{ row.count }} {{ 'kayıt' | t }} · {{ 'Ort.' | t }} {{ row.average | number:'1.0-2' }} {{ row.unit }}</p>
          }
        }
        @if (loadedView === 'calendar') {
          <app-search-box [(query)]="query" [(page)]="clientPage" [paginate]="true" [count]="(calendar | search:query:['dateUtc', 'type', 'unit']).length" />
          @for (row of (calendar | search:query:['dateUtc', 'type', 'unit'] | paginate:clientPage); track $index) {
            <p>{{ row.dateUtc | date:'dd.MM.yyyy':'UTC' }} (UTC) · {{ typeLabel(row.type) }} · {{ row.count }} {{ 'kayıt' | t }} · {{ 'Ort.' | t }} {{ row.average | number:'1.0-2' }} {{ row.unit }} · {{ row.minimum }}–{{ row.maximum }}</p>
          }
        }
        @if (loadedView === 'coverage') {
          <app-search-box [(query)]="query" [(page)]="clientPage" [paginate]="true" [count]="(coverage | search:query:['type', 'measurements', 'daysWithData']).length" />
          @for (row of (coverage | search:query:['type', 'measurements', 'daysWithData'] | paginate:clientPage); track $index) {
            <p>{{ typeLabel(row.type) }} · {{ row.measurements }} {{ 'ölçüm' | t }} · {{ row.daysWithData }} {{ 'gün' | t }} · {{ row.firstAtUtc | date:'dd.MM.yyyy' }} – {{ row.lastAtUtc | date:'dd.MM.yyyy' }}</p>
          }
        }
        @if (loadedView === 'devices') {
          <app-search-box [(query)]="query" [(page)]="clientPage" [paginate]="true" [count]="(devices | search:query:['deviceId']).length" />
          @for (row of (devices | search:query:['deviceId'] | paginate:clientPage); track row.deviceId) {
            <p>{{ 'Cihaz' | t }}: {{ row.deviceId }} · {{ row.count }} {{ 'ölçüm' | t }} · {{ 'Son' | t }}: {{ row.lastMeasuredAtUtc | date:'dd.MM.yyyy HH:mm' }}
              <button type="button" (click)="deviceId = row.deviceId; view = 'device'; load(1)" [disabled]="loading">{{ 'Ölçümleri getir' | t }}</button></p>
          }
        }
        @if (loadedView === 'detail') {
          <p>{{ 'Tür' | t }}: {{ typeLabel(loadedType) }} · {{ 'Birimler' | t }}: {{ units.join(', ') || ('Kayıt yok' | t) }}</p>
          @if (latestType; as value) { <p>{{ 'Son' | t }}: {{ value.value }} {{ value.unit }} · {{ value.measuredAt | date:'dd.MM.yyyy HH:mm' }}</p> }
          @if (extrema; as value) {
            <p>{{ 'En düşük' | t }}: {{ value.minimum ? value.minimum.value + ' ' + value.minimum.unit : ('Kayıt yok' | t) }} · {{ 'En yüksek' | t }}: {{ value.maximum ? value.maximum.value + ' ' + value.maximum.unit : ('Kayıt yok' | t) }}</p>
          }
          @if (variability; as value) {
            <p>{{ 'Örnek' | t }}: {{ value.sampleCount }} · {{ 'Ortalama' | t }}: {{ value.average === null ? ('Yok' | t) : (value.average | number:'1.0-2') }} · {{ 'Standart sapma' | t }}: {{ value.standardDeviation === null ? ('Yok' | t) : (value.standardDeviation | number:'1.0-2') }}</p>
            @if (value.isCapped) { <p>{{ 'Sunucu en fazla 2.000 kayıt kullandı; sonuç tüm kayıtları kapsamayabilir.' | t }}</p> }
          }
        }
        @if (comparison; as value) {
          <p>{{ value.disclaimer }}</p>
          <p>{{ 'İlk dönem' | t }}: {{ value.firstPeriod.count }} {{ 'kayıt' | t }} · {{ 'Ortalama' | t }}: {{ value.firstPeriod.average === null ? ('Yok' | t) : (value.firstPeriod.average | number:'1.0-2') }}</p>
          <p>{{ 'İkinci dönem' | t }}: {{ value.secondPeriod.count }} {{ 'kayıt' | t }} · {{ 'Ortalama' | t }}: {{ value.secondPeriod.average === null ? ('Yok' | t) : (value.secondPeriod.average | number:'1.0-2') }}</p>
        }
        @if (loadedView === 'latest' || loadedView === 'today' || loadedView === 'range' || loadedView === 'recent' || loadedView === 'device') {
          <app-search-box [label]="'Ölçümlerde ara' | t" [(query)]="query" [(page)]="clientPage" [paginate]="true" [pageOnly]="serverPaged" [count]="(measurements | search:query:['value', 'unit', 'measuredAt']).length" />
          @if (measurements.length === 0) { <p>{{ 'Ölçüm bulunamadı.' | t }}</p> }
          @for (row of (measurements | search:query:['value', 'unit', 'measuredAt'] | paginate:clientPage); track row.id) {
            <p>{{ typeLabel(row.type) }} · {{ row.value }} {{ row.unit }} · {{ row.measuredAt | date:'dd.MM.yyyy HH:mm' }}</p>
          }
          @if (serverPaged) {
            <div class="toolbar">
              <button type="button" (click)="load(page - 1)" [disabled]="loading || page <= 1">{{ 'Önceki sunucu sayfası' | t }}</button>
              <span>{{ 'Sayfa' | t }} {{ page }} · {{ total }} {{ 'kayıt' | t }}</span>
              <button type="button" (click)="load(page + 1)" [disabled]="loading || page * pageSize >= total">{{ 'Sonraki sunucu sayfası' | t }}</button>
            </div>
          }
        }
        @if (typeUnits.length) {
          <h2>{{ 'Kaydedilen tür ve birimler' | t }}</h2>
          <app-search-box [label]="'Türlerde ara' | t" [(query)]="typeQuery" [(page)]="typePage" [paginate]="true" [count]="(typeUnits | search:typeQuery:['type', 'unit']).length" />
          @for (row of (typeUnits | search:typeQuery:['type', 'unit'] | paginate:typePage); track $index) {
            <p>{{ typeLabel(row.type) }} · {{ row.unit }} · {{ row.count }} {{ 'kayıt' | t }}</p>
          }
        }
      }
    }
  `
})
export class MeasurementInsightsComponent implements OnInit {
  readonly labels = ['Nabız', 'Tansiyon', 'Kan şekeri', 'Oksijen satürasyonu', 'Vücut sıcaklığı', 'Adım'];
  patients: Patient[] = []; patientId = ''; patientsFailed = false; loading = false; loaded = false; error = '';
  view: InsightsView = 'summary'; loadedView: InsightsView = 'summary'; type: number | null = null; loadedType = 0;
  from = this.localDate(new Date(Date.now() - 30 * 86400000)); to = this.localDate(new Date());
  secondFrom = ''; secondTo = ''; deviceId = '';
  query = ''; clientPage = 1; typeQuery = ''; typePage = 1;
  page = 1; pageSize = 50; total = 0; serverPaged = false; disclaimer = '';
  measurements: HealthMeasurement[] = []; typeUnits: MeasurementTypeUnit[] = [];
  summary: MeasurementSummaryRow[] = []; trends: MeasurementTrend[] = []; calendar: MeasurementCalendarDay[] = [];
  coverage: MeasurementCoverage[] = []; devices: MeasurementDevice[] = [];
  units: string[] = []; latestType: HealthMeasurement | null = null; extrema: MeasurementExtrema | null = null;
  variability: MeasurementVariability | null = null; comparison: MeasurementComparison | null = null;

  constructor(public readonly auth: AuthService, private readonly api: MeasurementInsightsService,
    private readonly telecare: TelecareService, private readonly changeDetector: ChangeDetectorRef, private readonly language: LanguageService) {}
  ngOnInit(): void {
    const user = this.auth.session();
    if (user?.role === 'Patient') this.patientId = user.userId;
    if (user?.role === 'Doctor' || user?.role === 'Admin') this.loadPatients();
  }
  loadPatients(): void {
    this.patientsFailed = false;
    this.telecare.patients().subscribe({
      next: patients => { this.patients = patients; this.changeDetector.markForCheck(); },
      error: () => { this.patients = []; this.patientsFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  patientChanged(): void { this.loaded = false; this.error = ''; this.measurements = []; this.typeUnits = []; this.deviceId = ''; }
  typeLabel(type: number): string { return this.labels[type] ? this.language.translate(this.labels[type]) : `${this.language.translate('Tür')} ${type}`; }
  viewLabel(view: InsightsView): string {
    const labels: Record<InsightsView, string> = { summary: 'Özet', daily: 'Günlük eğilim', weekly: 'Haftalık eğilim', monthly: 'Aylık eğilim', calendar: 'Takvim',
      coverage: 'Veri kapsamı', latest: 'Son ölçümler', today: 'Bugün (UTC)', range: 'Tarih aralığı', recent: 'Son kayıtlar',
      devices: 'Cihaz özeti', device: 'Cihaz ölçümleri', detail: 'Tür ayrıntıları', compare: 'Dönem karşılaştırması' };
    return this.language.translate(labels[view]);
  }
  load(page: number): void {
    if (this.loading || !this.patientId || page < 1) return;
    const view = this.view;
    const needsRange = ['summary', 'daily', 'weekly', 'monthly', 'calendar', 'coverage', 'range', 'detail', 'compare', 'device'].includes(view);
    const range = needsRange ? this.validRange(this.from, this.to) : null;
    if (needsRange && !range) return;
    const second = view === 'compare' ? this.validRange(this.secondFrom, this.secondTo) : null;
    if (view === 'compare' && !second) return;
    if ((view === 'detail' || view === 'compare') && this.type === null) { this.error = 'Bu görünüm için ölçüm türü seçin.'; return; }
    if (view === 'device' && !this.deviceId.trim()) { this.error = 'Cihaz numarası girin.'; return; }
    this.loading = true; this.loaded = false; this.error = ''; this.disclaimer = ''; this.comparison = null;
    const patient = this.patientId; const type = this.type ?? undefined;
    if (view === 'detail' || view === 'compare') {
      const selectedType = this.type!;
      this.api.units(patient, selectedType).subscribe({
        next: units => {
          if (units.length > 1) { this.loading = false; this.error = 'Bu türde birden fazla birim var. Sunucu birimleri ayırmadan karşılaştırdığı için bu özet gösterilmiyor.'; this.changeDetector.markForCheck(); return; }
          if (view === 'detail' && units.length === 0) { this.loading = false; this.error = 'Bu tür için kayıt bulunamadı.'; this.changeDetector.markForCheck(); return; }
          this.units = units; this.loadedType = selectedType;
          if (view === 'detail') {
            forkJoin({ latest: this.api.latestByType(patient, selectedType), extrema: this.api.extrema(patient, range!, selectedType),
              variability: this.api.variability(patient, range!, selectedType), types: this.api.types(patient) }).subscribe({
              next: result => { this.latestType = result.latest; this.extrema = result.extrema; this.variability = result.variability; this.typeUnits = result.types; this.finish(view); },
              error: () => this.fail()
            });
          } else {
            this.api.compare(patient, selectedType, range!, second!).subscribe({
              next: result => { this.comparison = result; this.typeUnits = []; this.finish(view); },
              error: () => this.fail()
            });
          }
        },
        error: () => this.fail()
      });
      return;
    }
    if (view === 'summary') {
      forkJoin({ result: this.api.summary(patient, range!), types: this.api.types(patient) }).subscribe({
        next: value => { this.summary = value.result.types; this.disclaimer = value.result.disclaimer; this.typeUnits = value.types; this.finish(view); }, error: () => this.fail()
      });
    } else if (view === 'daily' || view === 'weekly' || view === 'monthly') {
      this.api.trends(patient, range!, view, type).subscribe({ next: value => { this.trends = value; this.finish(view); }, error: () => this.fail() });
    } else if (view === 'calendar') {
      this.api.calendar(patient, range!, type).subscribe({ next: value => { this.calendar = value; this.finish(view); }, error: () => this.fail() });
    } else if (view === 'coverage') {
      this.api.coverage(patient, range!).subscribe({ next: value => { this.coverage = value.types; this.finish(view); }, error: () => this.fail() });
    } else if (view === 'devices') {
      this.api.devices(patient).subscribe({ next: value => { this.devices = value; this.finish(view); }, error: () => this.fail() });
    } else if (view === 'latest' || view === 'today') {
      const request = view === 'latest' ? this.api.latest(patient) : this.api.today(patient);
      request.subscribe({ next: value => { this.measurements = value; this.serverPaged = false; this.finish(view); }, error: () => this.fail() });
    } else {
      let request: Observable<Page<HealthMeasurement>>;
      if (view === 'range') request = this.api.range(patient, range!, page, type);
      else if (view === 'recent') request = this.api.recent(patient, page, type);
      else request = this.api.deviceMeasurements(patient, this.deviceId.trim(), page, range!);
      request.subscribe({
        next: value => { this.measurements = value.items; this.page = value.page; this.pageSize = value.pageSize; this.total = value.totalCount; this.serverPaged = true; this.finish(view); },
        error: () => this.fail()
      });
    }
  }
  private finish(view: InsightsView): void {
    if (view !== 'summary' && view !== 'detail') this.typeUnits = [];
    this.loadedView = view; this.loaded = true; this.loading = false; this.clientPage = 1; this.changeDetector.markForCheck();
  }
  private fail(): void { this.loading = false; this.loaded = false; this.error = 'Ölçüm verileri yüklenemedi. Yetkiyi ve filtreleri kontrol edin.'; this.changeDetector.markForCheck(); }
  private validRange(fromValue: string, toValue: string): MeasurementRange | null {
    const from = new Date(fromValue); const to = new Date(toValue);
    if (!fromValue || !toValue || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) ||
        to.getTime() <= from.getTime() || to.getTime() - from.getTime() > 90 * 86400000) {
      this.error = 'Tarih aralığı geçerli ve en fazla 90 gün olmalıdır.'; return null;
    }
    return { fromUtc: from.toISOString(), toUtc: to.toISOString() };
  }
  private localDate(date: Date): string { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
}

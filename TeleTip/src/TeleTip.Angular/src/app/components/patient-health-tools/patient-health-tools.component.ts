import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { DeviceAgreement, MeasurementContinuity, MeasurementIntegrity, PatientBaseline, PatientHealthToolsService } from '../../services/patient-health-tools.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-patient-health-tools',
  imports: [DatePipe, TranslatePipe],
  styles: [`
    :host { display:block; }
    .tools { display:grid; gap:1rem; }
    .toolbar, .cards { display:flex; flex-wrap:wrap; gap:.75rem; align-items:center; }
    .card { flex:1 1 16rem; min-width:0; padding:1rem; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
    .card h3 { margin-top:0; }
    .metric { padding:.65rem 0; border-top:1px solid var(--border); }
    .note { padding:.8rem; border-left:4px solid var(--notice-border); background:var(--notice-bg); }
    .error { color:var(--danger); }
    details { margin-top:.5rem; }
    @media(max-width:600px) { .card { flex-basis:100%; } }
  `],
  template: `
    <section class="tools" aria-labelledby="health-tools-title">
      <header class="toolbar">
        <div><p class="eyebrow">{{ 'EK SAĞLIK ARAÇLARI' | t }}</p><h2 id="health-tools-title">{{ 'Ölçüm eğilimleri ve veri dışa aktarımı' | t }}</h2></div>
        <label>{{ 'Analiz dönemi' | t }}
          <select [value]="windowDays" (change)="changeWindow($event)" [disabled]="loading">
            <option value="7">{{ 'Son 7 gün' | t }}</option><option value="14">{{ 'Son 14 gün' | t }}</option>
            <option value="30">{{ 'Son 30 gün' | t }}</option><option value="90">{{ 'Son 90 gün' | t }}</option>
          </select>
        </label>
        <button type="button" (click)="load()" [disabled]="loading">{{ (loading ? 'Yükleniyor…' : 'Analizleri yenile') | t }}</button>
      </header>
      <p class="note">{{ 'Bu özetler yalnızca kayıtlı ölçümlere dayanır; tanı, risk değerlendirmesi, cihaz arızası veya tedavi önerisi değildir. Olağandışı görünen bir değer için sağlık profesyonelinize danışın.' | t }}</p>

      <div class="cards">
        <article class="card">
          <h3>{{ 'Kişisel baz çizgisi' | t }}</h3>
          @if (baselineError) { <p class="error" role="alert">{{ baselineError | t }}</p> }
          @if (baselineLoading) { <p role="status">{{ 'Kişisel geçmiş karşılaştırılıyor…' | t }}</p> }
          @if (baseline; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">{{ 'Analiz için kayıt sınırına ulaşıldı; tüm ölçümler kapsanmayabilir.' | t }}</p> }
            @if (!data.metrics.length) { <p>{{ 'Bu dönemde karşılaştırılabilir ölçüm bulunamadı.' | t }}</p> }
            @for (metric of data.metrics; track metric.measurementType + metric.unit) {
              <div class="metric">
                <strong>{{ typeLabel(metric.measurementType) }} · {{ metric.latestValue }} {{ metric.unit }}</strong>
                <p>{{ baselineStatus(metric.status) }} · {{ 'Geçmiş örnek' | t }}: {{ metric.baselineSampleCount }}
                  @if (metric.baselineMedian !== null) { · {{ 'Kişisel ortanca' | t }}: {{ metric.baselineMedian }} {{ metric.unit }} }
                </p>
                <small>{{ 'Son ölçüm' | t }} {{ metric.latestMeasuredAtUtc | date:'dd.MM.yyyy HH:mm' }}</small>
              </div>
            }
          }
        </article>

        <article class="card">
          <h3>{{ 'Ölçüm sürekliliği' | t }}</h3>
          @if (continuityError) { <p class="error" role="alert">{{ continuityError | t }}</p> }
          @if (continuityLoading) { <p role="status">{{ 'Ölçüm aralıkları inceleniyor…' | t }}</p> }
          @if (continuity; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">{{ 'Analiz için kayıt sınırına ulaşıldı.' | t }}</p> }
            @if (!data.metrics.length) { <p>{{ 'Bu dönemde ölçüm bulunamadı.' | t }}</p> }
            @for (metric of data.metrics; track metric.measurementType + metric.unit + metric.deviceId) {
              <div class="metric">
                <strong>{{ typeLabel(metric.measurementType) }} · {{ metric.measurementCount }} {{ 'kayıt' | t }}</strong>
                <p>{{ continuityStatus(metric.status) }} · {{ 'Tipik aralık' | t }}: {{ metric.typicalIntervalHours === null ? ('Yeterli geçmiş yok' | t) : metric.typicalIntervalHours + ' ' + ('saat' | t) }}</p>
                @if (metric.possibleGapCount) { <p>{{ metric.possibleGapCount }} {{ 'olası zaman boşluğu; en uzun' | t }} {{ metric.longestObservedGapHours }} {{ 'saat' | t }}.</p> }
                @for (gap of metric.possibleGaps; track gap.fromUtc) {
                  <small>{{ gap.fromUtc | date:'dd.MM HH:mm' }} – {{ gap.toUtc | date:'dd.MM HH:mm' }} ({{ gap.durationHours }} {{ 'saat' | t }})</small>
                }
              </div>
            }
          }
        </article>

        <article class="card">
          <h3>{{ 'Ölçüm verisi denetimi' | t }}</h3>
          @if (integrityError) { <p class="error" role="alert">{{ integrityError | t }}</p> }
          @if (integrityLoading) { <p role="status">{{ 'Veri kaynakları denetleniyor…' | t }}</p> }
          @if (integrity; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">{{ 'Denetim kayıt sınırına ulaştı; tüm dönem kapsanmayabilir.' | t }}</p> }
            <p>{{ data.report.analyzedMeasurementCount }} {{ 'ölçüm incelendi' | t }} · {{ data.report.measurementsWithFindings }} {{ 'kayıtta teknik bulgu' | t }}</p>
            <ul>
              <li>{{ 'Kaynağı belirtilmeyen' | t }}: {{ data.report.missingDeviceSourceCount }}</li>
              <li>{{ 'Bulunamayan / pasif cihaz' | t }}: {{ data.report.unknownDeviceCount }} / {{ data.report.inactiveDeviceCount }}</li>
              <li>{{ 'Gelecek zaman damgası' | t }}: {{ data.report.futureTimestampCount }}</li>
              <li>{{ 'Gecikmeli aktarım' | t }}: {{ data.report.delayedIngestionCount }}</li>
              <li>{{ 'Aynı değer ve zamana sahip kayıtlar' | t }}: {{ data.report.exactDuplicateCount }}</li>
            </ul>
            @if (data.report.findings.length) {
              <details><summary>{{ 'İşaretlenen kayıtları gör' | t }} ({{ data.report.findings.length }})</summary>
                @for (finding of data.report.findings; track finding.measurementId) {
                  <p>{{ typeLabel(finding.measurementType) }} · {{ finding.measuredAtUtc | date:'dd.MM.yyyy HH:mm' }} · {{ findingCodes(finding.findingCodes) }}</p>
                }
              </details>
            }
          }
        </article>

        <article class="card">
          <h3>{{ 'Cihazlar arası ölçüm karşılaştırması' | t }}</h3>
          @if (agreementError) { <p class="error" role="alert">{{ agreementError | t }}</p> }
          @if (agreementLoading) { <p role="status">{{ 'Yakın zamanlı ölçümler karşılaştırılıyor…' | t }}</p> }
          @if (agreement; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached || data.result.analysisTruncated) { <p class="note">{{ 'Karşılaştırma kapasite sınırına ulaştı; sonuçlar kısmi olabilir.' | t }}</p> }
            <p>{{ data.result.comparedPairCount }} {{ 'ölçüm çifti' | t }} · {{ data.result.measurementsWithoutDeviceId }} {{ 'kaynak bilgisi olmayan kayıt' | t }}</p>
            @if (!data.result.metrics.length) { <p>{{ 'Karşılaştırılabilir farklı cihaz kaydı bulunamadı.' | t }}</p> }
            @for (metric of data.result.metrics; track metric.measurementType + metric.unit) {
              <div class="metric"><strong>{{ typeLabel(metric.measurementType) }} · {{ metric.comparedPairCount }} {{ 'karşılaştırma' | t }}</strong>
                <p>{{ 'Ortanca fark' | t }}: {{ metric.medianAbsoluteDifference === null ? '—' : metric.medianAbsoluteDifference + ' ' + metric.unit }}
                  · {{ 'En yüksek fark' | t }}: {{ metric.maximumAbsoluteDifference === null ? '—' : metric.maximumAbsoluteDifference + ' ' + metric.unit }}</p>
              </div>
            }
          }
        </article>
      </div>

      <article class="card">
        <h3>{{ 'FHIR R4 sağlık kaydı dışa aktarımı' | t }}</h3>
        <p>{{ 'Seçilen döneme ait yetkili sağlık kayıtları tek bir FHIR R4 Bundle dosyası olarak indirilir. Dosya kişisel sağlık verisi içerir; yalnızca güvenli ve yetkili bir konumda saklayın.' | t }}</p>
        <button type="button" (click)="exportFhir()" [disabled]="exportLoading">
          {{ (exportLoading ? 'Dışa aktarılıyor…' : 'FHIR R4 dosyasını indir') | t }}
        </button>
        @if (exportError) { <p class="error" role="alert">{{ exportError | t }}</p> }
      </article>
    </section>
  `
})
export class PatientHealthToolsComponent implements OnChanges {
  @Input({ required: true }) patientId = '';
  windowDays = 30;
  loading = false;
  baselineLoading = false;
  continuityLoading = false;
  integrityLoading = false;
  agreementLoading = false;
  exportLoading = false;
  baseline: PatientBaseline | null = null;
  continuity: MeasurementContinuity | null = null;
  integrity: MeasurementIntegrity | null = null;
  agreement: DeviceAgreement | null = null;
  baselineError = '';
  continuityError = '';
  integrityError = '';
  agreementError = '';
  exportError = '';

  constructor(private readonly api: PatientHealthToolsService, private readonly changeDetector: ChangeDetectorRef, private readonly language: LanguageService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['patientId']?.currentValue) this.load();
  }

  load(): void {
    if (!this.patientId) return;
    this.loading = true;
    this.baselineLoading = this.continuityLoading = this.integrityLoading = this.agreementLoading = true;
    this.baselineError = this.continuityError = this.integrityError = this.agreementError = '';
    const range = this.dateRange();
    this.api.baseline(this.patientId, this.windowDays).subscribe({
      next: result => { this.baseline = result; this.baselineLoading = false; this.changed(); },
      error: () => { this.baseline = null; this.baselineError = 'Kişisel baz çizgisi alınamadı.'; this.baselineLoading = false; this.changed(); }
    });
    this.api.continuity(this.patientId, this.windowDays).subscribe({
      next: result => { this.continuity = result; this.continuityLoading = false; this.changed(); },
      error: () => { this.continuity = null; this.continuityError = 'Ölçüm sürekliliği alınamadı.'; this.continuityLoading = false; this.changed(); }
    });
    this.api.integrity(this.patientId, range.fromUtc, range.toUtc).subscribe({
      next: result => { this.integrity = result; this.integrityLoading = false; this.changed(); },
      error: () => { this.integrity = null; this.integrityError = 'Ölçüm veri denetimi alınamadı.'; this.integrityLoading = false; this.changed(); }
    });
    this.api.deviceAgreement(this.patientId, this.windowDays).subscribe({
      next: result => { this.agreement = result; this.agreementLoading = false; this.changed(); },
      error: () => { this.agreement = null; this.agreementError = 'Cihazlar arası karşılaştırma alınamadı.'; this.agreementLoading = false; this.changed(); }
    });
  }

  changeWindow(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (![7, 14, 30, 90].includes(value)) return;
    this.windowDays = value;
    this.load();
  }

  exportFhir(): void {
    if (!this.patientId || this.exportLoading) return;
    this.exportLoading = true;
    this.exportError = '';
    const range = this.dateRange();
    this.api.fhirBundle(this.patientId, range.fromUtc, range.toUtc).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `teletip-fhir-r4-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.exportLoading = false;
        this.changed();
      },
      error: () => { this.exportError = 'FHIR dosyası oluşturulamadı. Oturumunuzu ve tarih aralığını kontrol edip yeniden deneyin.'; this.exportLoading = false; this.changed(); }
    });
  }

  typeLabel(type: string | number): string {
    if (typeof type === 'string') return type;
    const label = ['Nabız', 'Tansiyon', 'Kan şekeri', 'Oksijen satürasyonu', 'Vücut sıcaklığı', 'Adım'][type];
    return label ? this.language.translate(label) : `${this.language.translate('Ölçüm')} ${type}`;
  }
  baselineStatus(status: string): string {
    const label = ({ InsufficientHistory: 'Karşılaştırma için yeterli geçmiş yok', WithinPersonalBaseline: 'Kişisel geçmiş aralığında',
      NotableDeviation: 'Kişisel geçmişten farklılık gözlendi', BaselineHasNoVariation: 'Geçmiş ölçümlerde değişkenlik yok' })[status];
    return label ? this.language.translate(label) : status;
  }
  continuityStatus(status: string): string {
    const label = ({ InsufficientHistory: 'Sıklığı karşılaştırmak için yeterli geçmiş yok', NoLargeGapsObserved: 'Belirgin zaman boşluğu görülmedi',
      PossibleDataGaps: 'Olası veri boşlukları var' })[status];
    return label ? this.language.translate(label) : status;
  }
  findingCodes(codes: string[]): string {
    const labels: Record<string, string> = { MissingDeviceSource: 'Kaynak yok', DeviceNotFound: 'Cihaz bulunamadı',
      DeviceInactive: 'Cihaz pasif', FutureMeasurementTimestamp: 'Gelecek zaman damgası',
      DelayedMeasurementIngestion: 'Gecikmeli aktarım', ExactDuplicateMeasurement: 'Olası yinelenen kayıt' };
    return codes.map(code => labels[code] ? this.language.translate(labels[code]) : code).join(', ');
  }

  private dateRange(): { fromUtc: string; toUtc: string } {
    const to = new Date();
    return { fromUtc: new Date(to.getTime() - this.windowDays * 86400000).toISOString(), toUtc: to.toISOString() };
  }
  private changed(): void {
    this.loading = this.baselineLoading || this.continuityLoading || this.integrityLoading || this.agreementLoading;
    this.changeDetector.markForCheck();
  }
}

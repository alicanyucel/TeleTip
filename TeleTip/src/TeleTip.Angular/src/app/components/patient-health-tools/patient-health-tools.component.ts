import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { DeviceAgreement, MeasurementContinuity, MeasurementIntegrity, PatientBaseline, PatientHealthToolsService } from '../../services/patient-health-tools.service';

@Component({
  selector: 'app-patient-health-tools',
  imports: [DatePipe],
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
        <div><p class="eyebrow">EK SAĞLIK ARAÇLARI</p><h2 id="health-tools-title">Ölçüm eğilimleri ve veri dışa aktarımı</h2></div>
        <label>Analiz dönemi
          <select [value]="windowDays" (change)="changeWindow($event)" [disabled]="loading">
            <option value="7">Son 7 gün</option><option value="14">Son 14 gün</option>
            <option value="30">Son 30 gün</option><option value="90">Son 90 gün</option>
          </select>
        </label>
        <button type="button" (click)="load()" [disabled]="loading">{{ loading ? 'Yükleniyor…' : 'Analizleri yenile' }}</button>
      </header>
      <p class="note">Bu özetler yalnızca kayıtlı ölçümlere dayanır; tanı, risk değerlendirmesi, cihaz arızası veya tedavi önerisi değildir. Olağandışı görünen bir değer için sağlık profesyonelinize danışın.</p>

      <div class="cards">
        <article class="card">
          <h3>Kişisel baz çizgisi</h3>
          @if (baselineError) { <p class="error" role="alert">{{ baselineError }}</p> }
          @if (baselineLoading) { <p role="status">Kişisel geçmiş karşılaştırılıyor…</p> }
          @if (baseline; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">Analiz için kayıt sınırına ulaşıldı; tüm ölçümler kapsanmayabilir.</p> }
            @if (!data.metrics.length) { <p>Bu dönemde karşılaştırılabilir ölçüm bulunamadı.</p> }
            @for (metric of data.metrics; track metric.measurementType + metric.unit) {
              <div class="metric">
                <strong>{{ typeLabel(metric.measurementType) }} · {{ metric.latestValue }} {{ metric.unit }}</strong>
                <p>{{ baselineStatus(metric.status) }} · Geçmiş örnek: {{ metric.baselineSampleCount }}
                  @if (metric.baselineMedian !== null) { · Kişisel ortanca: {{ metric.baselineMedian }} {{ metric.unit }} }
                </p>
                <small>Son ölçüm {{ metric.latestMeasuredAtUtc | date:'dd.MM.yyyy HH:mm' }}</small>
              </div>
            }
          }
        </article>

        <article class="card">
          <h3>Ölçüm sürekliliği</h3>
          @if (continuityError) { <p class="error" role="alert">{{ continuityError }}</p> }
          @if (continuityLoading) { <p role="status">Ölçüm aralıkları inceleniyor…</p> }
          @if (continuity; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">Analiz için kayıt sınırına ulaşıldı.</p> }
            @if (!data.metrics.length) { <p>Bu dönemde ölçüm bulunamadı.</p> }
            @for (metric of data.metrics; track metric.measurementType + metric.unit + metric.deviceId) {
              <div class="metric">
                <strong>{{ typeLabel(metric.measurementType) }} · {{ metric.measurementCount }} kayıt</strong>
                <p>{{ continuityStatus(metric.status) }} · Tipik aralık: {{ metric.typicalIntervalHours === null ? 'Yeterli geçmiş yok' : metric.typicalIntervalHours + ' saat' }}</p>
                @if (metric.possibleGapCount) { <p>{{ metric.possibleGapCount }} olası zaman boşluğu; en uzun {{ metric.longestObservedGapHours }} saat.</p> }
                @for (gap of metric.possibleGaps; track gap.fromUtc) {
                  <small>{{ gap.fromUtc | date:'dd.MM HH:mm' }} – {{ gap.toUtc | date:'dd.MM HH:mm' }} ({{ gap.durationHours }} saat)</small>
                }
              </div>
            }
          }
        </article>

        <article class="card">
          <h3>Ölçüm verisi denetimi</h3>
          @if (integrityError) { <p class="error" role="alert">{{ integrityError }}</p> }
          @if (integrityLoading) { <p role="status">Veri kaynakları denetleniyor…</p> }
          @if (integrity; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached) { <p class="note">Denetim kayıt sınırına ulaştı; tüm dönem kapsanmayabilir.</p> }
            <p>{{ data.report.analyzedMeasurementCount }} ölçüm incelendi · {{ data.report.measurementsWithFindings }} kayıtta teknik bulgu</p>
            <ul>
              <li>Kaynağı belirtilmeyen: {{ data.report.missingDeviceSourceCount }}</li>
              <li>Bulunamayan / pasif cihaz: {{ data.report.unknownDeviceCount }} / {{ data.report.inactiveDeviceCount }}</li>
              <li>Gelecek zaman damgası: {{ data.report.futureTimestampCount }}</li>
              <li>Gecikmeli aktarım: {{ data.report.delayedIngestionCount }}</li>
              <li>Aynı değer ve zamana sahip kayıtlar: {{ data.report.exactDuplicateCount }}</li>
            </ul>
            @if (data.report.findings.length) {
              <details><summary>İşaretlenen kayıtları gör ({{ data.report.findings.length }})</summary>
                @for (finding of data.report.findings; track finding.measurementId) {
                  <p>{{ typeLabel(finding.measurementType) }} · {{ finding.measuredAtUtc | date:'dd.MM.yyyy HH:mm' }} · {{ findingCodes(finding.findingCodes) }}</p>
                }
              </details>
            }
          }
        </article>

        <article class="card">
          <h3>Cihazlar arası ölçüm karşılaştırması</h3>
          @if (agreementError) { <p class="error" role="alert">{{ agreementError }}</p> }
          @if (agreementLoading) { <p role="status">Yakın zamanlı ölçümler karşılaştırılıyor…</p> }
          @if (agreement; as data) {
            <p>{{ data.disclaimer }}</p>
            @if (data.dataLimitReached || data.result.analysisTruncated) { <p class="note">Karşılaştırma kapasite sınırına ulaştı; sonuçlar kısmi olabilir.</p> }
            <p>{{ data.result.comparedPairCount }} ölçüm çifti · {{ data.result.measurementsWithoutDeviceId }} kaynak bilgisi olmayan kayıt</p>
            @if (!data.result.metrics.length) { <p>Karşılaştırılabilir farklı cihaz kaydı bulunamadı.</p> }
            @for (metric of data.result.metrics; track metric.measurementType + metric.unit) {
              <div class="metric"><strong>{{ typeLabel(metric.measurementType) }} · {{ metric.comparedPairCount }} karşılaştırma</strong>
                <p>Ortanca fark: {{ metric.medianAbsoluteDifference === null ? '—' : metric.medianAbsoluteDifference + ' ' + metric.unit }}
                  · En yüksek fark: {{ metric.maximumAbsoluteDifference === null ? '—' : metric.maximumAbsoluteDifference + ' ' + metric.unit }}</p>
              </div>
            }
          }
        </article>
      </div>

      <article class="card">
        <h3>FHIR R4 sağlık kaydı dışa aktarımı</h3>
        <p>Seçilen döneme ait yetkili sağlık kayıtları tek bir FHIR R4 Bundle dosyası olarak indirilir. Dosya kişisel sağlık verisi içerir; yalnızca güvenli ve yetkili bir konumda saklayın.</p>
        <button type="button" (click)="exportFhir()" [disabled]="exportLoading">
          {{ exportLoading ? 'Dışa aktarılıyor…' : 'FHIR R4 dosyasını indir' }}
        </button>
        @if (exportError) { <p class="error" role="alert">{{ exportError }}</p> }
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

  constructor(private readonly api: PatientHealthToolsService, private readonly changeDetector: ChangeDetectorRef) {}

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
    return ['Nabız', 'Tansiyon', 'Kan şekeri', 'Oksijen satürasyonu', 'Vücut sıcaklığı', 'Adım'][type] ?? `Ölçüm ${type}`;
  }
  baselineStatus(status: string): string {
    return ({ InsufficientHistory: 'Karşılaştırma için yeterli geçmiş yok', WithinPersonalBaseline: 'Kişisel geçmiş aralığında',
      NotableDeviation: 'Kişisel geçmişten farklılık gözlendi', BaselineHasNoVariation: 'Geçmiş ölçümlerde değişkenlik yok' })[status] ?? status;
  }
  continuityStatus(status: string): string {
    return ({ InsufficientHistory: 'Sıklığı karşılaştırmak için yeterli geçmiş yok', NoLargeGapsObserved: 'Belirgin zaman boşluğu görülmedi',
      PossibleDataGaps: 'Olası veri boşlukları var' })[status] ?? status;
  }
  findingCodes(codes: string[]): string {
    const labels: Record<string, string> = { MissingDeviceSource: 'Kaynak yok', DeviceNotFound: 'Cihaz bulunamadı',
      DeviceInactive: 'Cihaz pasif', FutureMeasurementTimestamp: 'Gelecek zaman damgası',
      DelayedMeasurementIngestion: 'Gecikmeli aktarım', ExactDuplicateMeasurement: 'Olası yinelenen kayıt' };
    return codes.map(code => labels[code] ?? code).join(', ');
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

import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { PrivacyRequest, PrivacyRequestType, PrivacyService } from '../../services/privacy.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, TranslatePipe],
  styles: [`
    .privacy-page { display:grid; gap:1.25rem; max-width:900px; margin:0 auto; }
    .privacy-page .back-link { width:fit-content; text-decoration:none; font-weight:650; }
    .page-header { display:grid; gap:.4rem; }
    .page-header h1, .page-header p { margin:0; }
    .eyebrow { color:var(--accent); font-size:.75rem; font-weight:750; letter-spacing:.09em; }
    .panel { padding:clamp(1rem, 3vw, 1.5rem); border:1px solid var(--border); border-radius:14px; background:var(--surface); box-shadow:var(--card-shadow); }
    .panel h2 { margin-top:0; }
    .format-grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap:.75rem; margin:1rem 0; }
    .format-button { display:grid; justify-items:start; gap:.25rem; min-height:5rem; padding:.85rem 1rem; border:1px solid var(--input-border); border-radius:10px; background:var(--button-bg); color:var(--text); text-align:left; font-weight:700; }
    .format-button span { color:var(--muted); font-size:.85rem; font-weight:400; }
    .format-button:hover:not(:disabled) { border-color:var(--accent); background:color-mix(in srgb, var(--accent) 10%, var(--button-bg)); }
    .status-chip { width:fit-content; padding:.2rem .6rem; border-radius:999px; background:var(--page-bg); color:var(--muted); font-size:.85rem; }
    .request-list { display:grid; gap:.65rem; }
    .privacy-page .form-card { max-width:none; margin:0; }
  `],
  template: `
    <main class="privacy-page">
    <a class="back-link" routerLink="/dashboard">← {{ 'Genel bakış' | t }}</a>
    <header class="page-header">
      <span class="eyebrow">{{ 'GİZLİLİK VE VERİLER' | t }}</span>
      <h1>{{ 'Kişisel verilerim' | t }}</h1>
      <p>{{ 'Veri kopyanızı indirin veya kişisel verilerinizle ilgili başvurularınızı yönetin.' | t }}</p>
    </header>
    <section class="panel">
      <h2>{{ 'Veri kopyamı indir' | t }}</h2>
      <p>{{ 'İhtiyacınıza uygun biçimi seçin. PDF ve Word dosyaları okunabilir rapor olarak hazırlanır; JSON alan yapısını korur ve tarihleri okunur biçimde gösterir.' | t }}</p>
      <p class="notice">{{ 'İndirme kişisel ve sağlık bilgileri içerir. Dosyayı güvenli bir cihazda saklayın ve başkalarıyla paylaşırken dikkatli olun.' | t }}</p>
      <div class="format-grid" [attr.aria-label]="'İndirme biçimi seçin' | t">
        <button type="button" class="format-button" (click)="download('json')" [disabled]="downloading">
          JSON <span>{{ 'Yapılandırılmış veri · okunur tarihler' | t }}</span>
        </button>
        <button type="button" class="format-button" (click)="download('pdf')" [disabled]="downloading">
          PDF <span>{{ 'Kolay okunur ve yazdırılabilir rapor' | t }}</span>
        </button>
        <button type="button" class="format-button" (click)="download('word')" [disabled]="downloading">
          Word (.docx) <span>{{ 'Düzenlenebilir rapor' | t }}</span>
        </button>
      </div>
      @if (downloading) { <p role="status">{{ 'Veri kopyanız hazırlanıyor…' | t }}</p> }
      @if (downloadError) { <p role="alert">{{ downloadError }}</p> }
      @if (downloadMessage) { <p role="status">{{ downloadMessage }}</p> }
    </section>
    <section class="panel">
      <h2>{{ 'Yeni başvuru' | t }}</h2>
      <p>{{ 'Silme seçeneği verileri hemen silmez; değerlendirilmek üzere bir başvuru oluşturur.' | t }}</p>
      <form #form="ngForm" (ngSubmit)="form.valid && submit()">
        <label>{{ 'Başvuru türü' | t }}
          <select name="type" [(ngModel)]="type" required>
            <option value="Access">{{ 'Verilere erişim' | t }}</option>
            <option value="Correction">{{ 'Düzeltme' | t }}</option>
            <option value="Deletion">{{ 'Silme başvurusu' | t }}</option>
          </select>
        </label>
        <label>{{ 'Açıklama' | t }}
          <textarea name="details" [(ngModel)]="details" required maxlength="2000" rows="4"></textarea>
        </label>
        <button class="primary" type="submit" [disabled]="form.invalid || !details.trim() || saving">{{ 'Başvuru gönder' | t }}</button>
      </form>
      @if (submitError) { <p role="alert">{{ submitError }}</p> }
    </section>
    <section class="panel">
    <h2>{{ 'Başvurularım' | t }}</h2>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(items | search:query:['details', 'status']).length" />
    @if (loading) {
      <p>{{ 'Başvurular yükleniyor…' | t }}</p>
    }
    @if (failed) {
    <p role="alert">{{ loadError }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p>
    }
    @if (!loading && !failed && items.length === 0) {
      <p>{{ 'Henüz başvurunuz yok.' | t }}</p>
    }
    @for (item of (items | search:query:['details', 'status'] | paginate:searchPage); track item.id) {
      <article class="card list-item">
        <strong>{{ typeLabel(item.type) }}</strong>
        <span>{{ item.details }}</span>
        <span class="status-chip">{{ 'Durum' | t }}: {{ item.status }}</span>
        <time>{{ formatCreatedAt(item.createdAtUtc) }}</time>
      </article>
    }
    </section>
    </main>
  `
})
export class PrivacyComponent implements OnInit {
  items: PrivacyRequest[] = [];
  query = '';
  searchPage = 1;
  type: PrivacyRequestType = 'Access';
  details = '';
  loading = false;
  failed = false;
  loadError = '';
  saving = false;
  downloading = false;
  downloadError = '';
  downloadMessage = '';
  submitError = '';

  constructor(
    private readonly api: PrivacyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.loadError = '';
    this.api.requests().subscribe({
      next: items => { this.items = items; this.loading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.items = [];
        this.loading = false;
        this.failed = true;
        this.loadError = this.describeRequestError(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  async submit(): Promise<void> {
    const details = this.details.trim();
    if (!details || details.length > 2000 || this.saving) return;
    const type = this.type;
    this.saving = true;
    this.submitError = '';
    if (type === 'Deletion') {
      const result = await Swal.fire({
        title: this.language.translate('Silme başvurusu gönderilsin mi?'),
        text: this.language.translate('Bu işlem verilerinizi hemen silmez; başvurunuz değerlendirilir.'),
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: this.language.translate('Başvuruyu gönder'),
        cancelButtonText: this.language.translate('Vazgeç')
      });
      if (!result.isConfirmed) { this.saving = false; this.changeDetector.markForCheck(); return; }
    }
    this.api.submit(type, details).subscribe({
      next: () => {
        this.saving = false;
        this.details = '';
        this.type = 'Access';
        this.toastr.success(this.language.translate('Başvurunuz oluşturuldu.'));
        this.load();
      },
      error: () => {
        this.saving = false;
        this.submitError = this.language.translate('Başvurunuz gönderilemedi. Oturumunuzu ve sunucu bağlantınızı kontrol edip tekrar deneyin.');
        this.toastr.error(this.submitError);
        this.changeDetector.markForCheck();
      }
    });
  }

  download(format: 'json' | 'pdf' | 'word'): void {
    if (this.downloading) return;
    this.downloading = true;
    this.downloadError = '';
    this.downloadMessage = '';
    this.api.exportData().subscribe({
      next: data => { void this.createDownload(data, format); },
      error: (error: unknown) => {
        this.downloadError = this.describeDownloadError(error);
        this.downloading = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  private async createDownload(data: Blob, format: 'json' | 'pdf' | 'word'): Promise<void> {
    try {
      if (format === 'json') {
        const parsed: unknown = JSON.parse(await data.text());
        const localized = this.localizeExportDates(parsed);
        const json = new Blob([JSON.stringify(localized)], { type: 'application/json;charset=utf-8' });
        this.saveBlob(json, 'teletip-kisisel-veriler.json');
      } else {
        const parsed: unknown = JSON.parse(await data.text());
        const lines = this.exportLines(parsed);
        if (format === 'pdf') {
          const [pdfMake, pdfFonts] = await Promise.all([
            import('pdfmake/build/pdfmake'),
            import('pdfmake/build/vfs_fonts')
          ]);
          const content: import('pdfmake/interfaces').Content[] = lines.map(line => line.kind === 'section'
            ? { text: line.text, style: 'section', margin: [0, 10 + Math.min(line.level, 3) * 2, 0, 3] }
            : line.kind === 'record'
              ? { text: line.text, style: 'record', margin: [line.level * 10, 4, 0, 2] }
              : { text: line.text, margin: [line.level * 10, 2, 0, 2] });
          const pdfDocument = pdfMake.createPdf({
            content: [
              { text: this.language.translate('TeleTip · Kişisel Veri Kopyası'), style: 'title' },
              { text: `${this.language.translate('Oluşturulma')}: ${new Date().toLocaleString('tr-TR')}`, style: 'meta', margin: [0, 0, 0, 12] },
              { text: this.language.translate('Bu dosya kişisel ve sağlık bilgileri içerir. Güvenli saklayın.'), style: 'notice', margin: [0, 0, 0, 12] },
              ...content
            ],
            defaultStyle: { font: 'Roboto', fontSize: 9, lineHeight: 1.2 },
            styles: {
              title: { fontSize: 18, bold: true, color: '#126b87' },
              meta: { fontSize: 9, color: '#526b79' },
              notice: { fontSize: 9, bold: true, color: '#7a4c10' },
              section: { fontSize: 12, bold: true, color: '#126b87' },
              record: { fontSize: 10, bold: true }
            },
            pageMargins: [40, 48, 40, 48]
          }, undefined, undefined, pdfFonts.default);
          const pdf = await new Promise<Blob>(resolve => pdfDocument.getBlob(resolve));
          this.saveBlob(pdf, 'teletip-kisisel-veriler.pdf');
        } else {
          const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
          const children = [
            new Paragraph({ text: this.language.translate('TeleTip · Kişisel Veri Kopyası'), heading: HeadingLevel.TITLE }),
            new Paragraph({ text: `${this.language.translate('Oluşturulma')}: ${new Date().toLocaleString('tr-TR')}` }),
            new Paragraph({ text: this.language.translate('Bu dosya kişisel ve sağlık bilgileri içerir. Güvenli saklayın.') }),
            ...lines.map(line => line.kind === 'section'
              ? new Paragraph({ text: line.text, heading: line.level < 2 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2 })
              : line.kind === 'record'
                ? new Paragraph({ text: line.text, heading: HeadingLevel.HEADING_3 })
                : new Paragraph({
                  children: [
                    new TextRun({ text: `${'  '.repeat(Math.min(line.level, 8))}${line.label}: `, bold: true }),
                    new TextRun(line.value)
                  ],
                  spacing: { after: 100 }
                }))
          ];
          const word = await Packer.toBlob(new Document({ sections: [{ children }] }));
          this.saveBlob(word, 'teletip-kisisel-veriler.docx');
        }
      }
      this.downloadMessage = this.language.translate('Dosyanız indirilmeye hazır.');
    } catch (error: unknown) {
      this.downloadError = error instanceof Error
        ? `${this.language.translate('Dosya oluşturulamadı')}: ${error.message}`
        : `${this.language.translate('Dosya oluşturulamadı')}: ${String(error)}. ${this.language.translate('JSON dışa aktarımını deneyebilir veya daha sonra yeniden deneyebilirsiniz.')}`;
    } finally {
      this.downloading = false;
      this.changeDetector.markForCheck();
    }
  }

  private exportLines(data: unknown): Array<{ kind: 'section' | 'record' | 'value'; text: string; label: string; value: string; level: number }> {
    const lines: Array<{ kind: 'section' | 'record' | 'value'; text: string; label: string; value: string; level: number }> = [];
    const visit = (value: unknown, key: string, level: number): void => {
      if (Array.isArray(value)) {
        lines.push({ kind: 'section', text: `${this.labelFor(key)} (${value.length})`, label: '', value: '', level });
        value.forEach((item, index) => {
          if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
            lines.push({ kind: 'record', text: `${this.language.translate('Kayıt')} ${index + 1}`, label: '', value: '', level: level + 1 });
            for (const [childKey, childValue] of Object.entries(item)) visit(childValue, childKey, level + 2);
          } else {
            const text = this.formatExportValue(item, key);
            lines.push({ kind: 'value', text: `${this.language.translate('Kayıt')} ${index + 1}: ${text}`, label: `${this.language.translate('Kayıt')} ${index + 1}`, value: text, level: level + 1 });
          }
        });
        return;
      }
      if (value !== null && typeof value === 'object') {
        if (key) lines.push({ kind: 'section', text: this.labelFor(key), label: '', value: '', level });
        for (const [childKey, childValue] of Object.entries(value)) visit(childValue, childKey, key ? level + 1 : level);
        return;
      }
      const label = this.labelFor(key);
      const formatted = this.formatExportValue(value, key);
      lines.push({ kind: 'value', text: `${label}: ${formatted}`, label, value: formatted, level });
    };
    visit(data, '', 0);
    return lines;
  }

  private labelFor(key: string): string {
    const labels: Record<string, string> = {
      exportedAtUtc: 'Dışa aktarım zamanı', subjectId: 'Kullanıcı numarası', subjectRole: 'Hesap türü',
      privacyRequests: 'Gizlilik başvuruları', subscriptions: 'Abonelikler', profile: 'Profil',
      healthMeasurements: 'Sağlık ölçümleri', devices: 'Cihazlar', consultations: 'Görüşmeler',
      prescriptions: 'Reçeteler', medicalReports: 'Tıbbi raporlar', aiAnalyses: 'Analizler',
      notifications: 'Bildirimler', chatMessages: 'Mesajlar', emergencyIncidents: 'Acil durum kayıtları',
      emergencyLocationSnapshots: 'Acil durum konum kayıtları', emergencyEvents: 'Acil durum olayları',
      dicomStudies: 'Görüntüleme kayıtları', careConferences: 'Bakım toplantıları',
      careConferenceNotes: 'Bakım toplantısı notları', careConferenceDecisions: 'Bakım toplantısı kararları',
      careActionItems: 'Bakım görevleri', id: 'Kayıt numarası', firstName: 'Ad', lastName: 'Soyad',
      dateOfBirth: 'Doğum tarihi', specialization: 'Uzmanlık alanı', licenseNumber: 'Lisans numarası',
      phoneNumber: 'Telefon', email: 'E-posta', title: 'Başlık',
      content: 'İçerik', createdAt: 'Oluşturulma zamanı', createdAtUtc: 'Oluşturulma zamanı',
      updatedAt: 'Güncellenme zamanı', updatedAtUtc: 'Güncellenme zamanı', deletedAt: 'Silinme zamanı',
      deletedAtUtc: 'Silinme zamanı', isDeleted: 'Silinmiş', emergencyAllergies: 'Bilinen alerjiler',
      emergencyMedications: 'İlaçlar', emergencyConditions: 'Bilinen durumlar',
      emergencyContactName: 'Acil durumda aranacak kişi', emergencyContactPhone: 'Acil durum telefonu',
      value: 'Değer', unit: 'Birim', measuredAt: 'Ölçüm zamanı', reportedAtUtc: 'Bildirim zamanı',
      medicationName: 'İlaç adı', dosage: 'Doz', instructions: 'Kullanım talimatı'
    };
    return labels[key] ? this.language.translate(labels[key]) : key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, char => char.toLocaleUpperCase('tr-TR'));
  }

  private formatExportValue(value: unknown, key = ''): string {
    if (value === null || value === undefined || value === '') return this.language.translate('Belirtilmemiş');
    if (typeof value === 'boolean') return this.language.translate(value ? 'Evet' : 'Hayır');
    if (typeof value === 'object') return JSON.stringify(value);
    if (typeof value === 'string') return this.formatExportDate(value, key) ?? value;
    return String(value);
  }

  private localizeExportDates(value: unknown, key = ''): unknown {
    if (Array.isArray(value)) return value.map(item => this.localizeExportDates(item, key));
    if (value !== null && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [
        childKey,
        this.localizeExportDates(childValue, childKey)
      ]));
    }
    return typeof value === 'string' ? this.formatExportDate(value, key) ?? value : value;
  }

  private formatExportDate(value: string, key: string): string | null {
    const hasTime = /T\d{2}:\d{2}/.test(value);
    const isDateField = /(?:Date|At(?:Utc)?|Time)$/i.test(key) || /^dateOfBirth$/i.test(key);
    if (!isDateField || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) return null;

    const year = Number(value.slice(0, 4));
    const month = Number(value.slice(5, 7));
    const day = Number(value.slice(8, 10));
    if (month < 1 || month > 12 || day < 1 || day > new Date(year, month, 0).getDate()) return null;

    const date = hasTime ? new Date(value) : new Date(year, month - 1, day);
    if (Number.isNaN(date.getTime())) return null;

    return new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(hasTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' as const } : {})
    }).format(date);
  }

  private saveBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private describeDownloadError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return this.language.translate('API sunucusuna bağlanılamadı. Backend’in çalıştığını kontrol edin.');
      if (error.status === 401) return this.language.translate('Oturumunuz sona ermiş. Yeniden giriş yapın.');
      if (error.status === 403) return this.language.translate('Veri kopyasını indirme yetkiniz bulunmuyor.');
      return `${this.language.translate('Veri kopyası alınamadı')} (HTTP ${error.status}).`;
    }
    return error instanceof Error && error.message
      ? `${this.language.translate('Veri kopyası alınamadı')}: ${error.message}`
      : this.language.translate('Veri kopyası alınamadı. Tekrar deneyin.');
  }

  private describeRequestError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return this.language.translate('Başvurular yüklenemedi. Beklenmeyen bir hata oluştu.');
    if (error.status === 0) return this.language.translate('Başvurular yüklenemedi: API sunucusuna bağlanılamıyor. Backend’in çalıştığını kontrol edin.');
    if (error.status === 401) return this.language.translate('Başvurular yüklenemedi: oturumunuz sona ermiş. Yeniden giriş yapın.');
    if (error.status === 403) return this.language.translate('Başvurular yüklenemedi: bu alan için hesabınızın yetkisi bulunmuyor.');
    return `${this.language.translate('Başvurular yüklenemedi')} (HTTP ${error.status}). ${this.language.translate('Tekrar deneyin.')}`;
  }

  typeLabel(type: PrivacyRequestType): string {
    switch (type) {
      case 'Access': return this.language.translate('Verilere erişim');
      case 'Correction': return this.language.translate('Düzeltme');
      case 'Deletion': return this.language.translate('Silme');
      default: return type;
    }
  }

  trackById(_: number, item: PrivacyRequest): string | number {
    return item.id;
  }

  formatCreatedAt(value: string | number | Date): string {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }
}

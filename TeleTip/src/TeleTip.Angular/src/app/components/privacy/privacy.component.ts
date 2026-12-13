import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { PrivacyRequest, PrivacyRequestType, PrivacyService } from '../../services/privacy.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a href="/dashboard">← Genel bakış</a>
    <h1>Kişisel verilerim</h1>
    <p>Verilerinizi indirebilir veya kişisel verilerinizle ilgili başvuru yapabilirsiniz.</p>
    <section class="card">
      <h2>Verilerimi indir</h2>
      <p>Dosya hassas kişisel ve sağlık bilgileri içerebilir. Güvenli bir cihazda saklayın.</p>
      <button type="button" class="primary" (click)="download()" [disabled]="downloading">
        {{ downloading ? 'Hazırlanıyor…' : 'JSON olarak indir' }}
      </button>
    </section>
    <section class="form-card">
      <h2>Yeni başvuru</h2>
      <p>Silme seçeneği verileri hemen silmez; değerlendirilmek üzere bir başvuru oluşturur.</p>
      <form #form="ngForm" (ngSubmit)="form.valid && submit()">
        <label>Başvuru türü
          <select name="type" [(ngModel)]="type" required>
            <option value="Access">Verilere erişim</option>
            <option value="Correction">Düzeltme</option>
            <option value="Deletion">Silme başvurusu</option>
          </select>
        </label>
        <label>Açıklama
          <textarea name="details" [(ngModel)]="details" required maxlength="2000" rows="4"></textarea>
        </label>
        <button class="primary" type="submit" [disabled]="form.invalid || !details.trim() || saving">Başvuru gönder</button>
      </form>
    </section>
    <h2>Başvurularım</h2>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(items | search:query:['details', 'status']).length" />
    @if (loading) {
      <p>Başvurular yükleniyor…</p>
    }
    @if (failed) {
      <p role="alert">Başvurular yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p>
    }
    @if (!loading && !failed && items.length === 0) {
      <p>Henüz başvurunuz yok.</p>
    }
    @for (item of (items | search:query:['details', 'status'] | paginate:searchPage); track item.id) {
      <article class="card list-item">
        <strong>{{ typeLabel(item.type) }}</strong>
        <span>{{ item.details }}</span>
        <span>Durum: {{ item.status }}</span>
        <time>{{ formatCreatedAt(item.createdAtUtc) }}</time>
      </article>
    }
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
  saving = false;
  downloading = false;

  constructor(
    private readonly api: PrivacyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.requests().subscribe({
      next: items => { this.items = items; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.items = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  async submit(): Promise<void> {
    const details = this.details.trim();
    if (!details || details.length > 2000 || this.saving) return;
    const type = this.type;
    this.saving = true;
    if (type === 'Deletion') {
      const result = await Swal.fire({
        title: 'Silme başvurusu gönderilsin mi?',
        text: 'Bu işlem verilerinizi hemen silmez; başvurunuz değerlendirilir.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Başvuruyu gönder',
        cancelButtonText: 'Vazgeç'
      });
      if (!result.isConfirmed) { this.saving = false; this.changeDetector.markForCheck(); return; }
    }
    this.api.submit(type, details).subscribe({
      next: () => {
        this.saving = false;
        this.details = '';
        this.type = 'Access';
        this.toastr.success('Başvurunuz oluşturuldu.');
        this.load();
      },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }

  download(): void {
    if (this.downloading) return;
    this.downloading = true;
    this.api.exportData().subscribe({
      next: data => {
        const url = URL.createObjectURL(data);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'teletip-kisisel-veriler.json';
        link.click();
        URL.revokeObjectURL(url);
        this.downloading = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.downloading = false; this.changeDetector.markForCheck(); }
    });
  }

  typeLabel(type: PrivacyRequestType): string {
    switch (type) {
      case 'Access': return 'Verilere erişim';
      case 'Correction': return 'Düzeltme';
      case 'Deletion': return 'Silme';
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

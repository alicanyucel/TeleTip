import { DatePipe } from '@angular/common';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { Patient } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { DicomService, DicomStudy } from '../../services/dicom.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { LanguageService } from '../../services/language.service';
import { DicomViewerComponent } from './dicom-viewer.component';

@Component({
  selector: 'app-dicom',
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent, TranslatePipe, DicomViewerComponent],
  template: `
    <main class="dicom-page">
      <a class="back-link" routerLink="/dashboard"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> {{ 'Genel bakış' | t }}</a>
      <header class="dicom-hero">
        <div>
          <p class="eyebrow">RADYOLOJİ</p>
          <h1><i class="fa-solid fa-x-ray" aria-hidden="true"></i> {{ 'DICOM kayıtları' | t }}</h1>
          <p>{{ 'DICOM kayıtlarını görüntüleyebilir, indirebilir ve silebilirsiniz. Doktorlar çalışma notlarını güncelleyebilir; görüntüler tanı yerine geçmez.' | t }}</p>
        </div>
      </header>
      <form class="dicom-upload-card" #uploadForm="ngForm" (ngSubmit)="uploadForm.valid && upload()">
        <div class="dicom-section-heading">
          <span class="dicom-section-icon"><i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i></span>
          <div><p class="eyebrow">DOSYA YÜKLEME</p><h2>{{ 'DICOM dosyası yükle' | t }}</h2></div>
        </div>
      @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
        @if (patientsFailed) { <p role="alert">{{ 'Hasta listesi yüklenemedi.' | t }} <button type="button" (click)="loadPatients()">{{ 'Tekrar dene' | t }}</button></p> }
        <label>{{ 'Hasta' | t }}<select name="patientId" [(ngModel)]="patientId" required [disabled]="busy">
          <option value="">{{ 'Hasta seçin' | t }}</option>
          @for (patient of patients; track patient.id) {
            <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option>
          }
        </select></label>
      }
      @if (auth.session()?.role === 'Patient' && !patientId) { <p role="alert">{{ 'Hasta hesabı doğrulanamadı; yeniden giriş yapın.' | t }}</p> }
      <label>{{ 'DICOM dosyası' | t }}<input #fileInput type="file" accept=".dcm,application/dicom" (change)="chooseFile($event)" [disabled]="busy"></label>
      @if (file) { <p>{{ 'Seçilen dosya:' | t }} {{ file.name }}</p> }
      @if (file && !patientId && !patientsFailed) { <p role="status">{{ 'Yüklemek için önce hasta seçin.' | t }}</p> }
      <p>{{ 'MR dahil geçerli DICOM dosyalarını (.dcm) yükleyebilirsiniz. En fazla 100 MiB; sunucu biçimi doğrular.' | t }}</p>
      @if (uploading) {
        <div class="dicom-upload-progress" role="status" aria-live="polite">
          <span>{{ 'DICOM dosyası yükleniyor…' | t }} @if (uploadProgress !== null) { {{ uploadProgress }}% }</span>
          <progress [attr.value]="uploadProgress" max="100" [attr.aria-label]="'DICOM yükleme ilerlemesi' | t"></progress>
        </div>
      }
      @if (uploadError) { <p role="alert">{{ uploadError }}</p> }
      <button type="submit" class="dicom-primary dicom-upload-button" [disabled]="busy || !file || !patientId || uploadForm.invalid || patientsFailed">
        <i class="fa-solid" [class.fa-spinner]="uploading" [class.fa-spin]="uploading" [class.fa-upload]="!uploading" aria-hidden="true"></i>
        {{ (uploading ? 'Yükleme sürüyor…' : 'Yükle') | t }}
      </button>
      </form>
    <section class="dicom-records">
      <div class="dicom-section-heading dicom-record-heading">
        <div class="dicom-section-heading-copy">
          <span class="dicom-section-icon"><i class="fa-solid fa-folder-open" aria-hidden="true"></i></span>
          <div><p class="eyebrow">ÇALIŞMA LİSTESİ</p><h2>DICOM kayıtları</h2></div>
        </div>
      </div>
    @if (loading) { <p>{{ 'Kayıtlar yükleniyor…' | t }}</p> }
    <div class="dicom-list-toolbar">
      <label class="dicom-page-size">Sayfa boyutu
        <select [(ngModel)]="pageSize" name="pageSize" (ngModelChange)="changePageSize($event)">
          <option [ngValue]="10">10 kayıt</option>
          <option [ngValue]="25">25 kayıt</option>
          <option [ngValue]="50">50 kayıt</option>
        </select>
      </label>
      <button type="button" class="dicom-action dicom-refresh" [disabled]="loading || busy" (click)="load()">
        <i class="fa-solid fa-rotate-right" [class.fa-spin]="loading" aria-hidden="true"></i> {{ 'DICOM kayıtlarını yenile' | t }}
      </button>
    </div>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [pageSize]="pageSize" [count]="(studies | search:query:['originalFileName', 'modality', 'studyDescription', 'clinicalNotes']).length" />
    @if (failed) { <p role="alert">{{ 'Kayıtlar yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (!loading && !failed && studies.length > 0) { <p role="status">{{ 'DICOM kayıtları yüklendi.' | t }}</p> }
    @if (!loading && !failed && studies.length === 0) { <p>{{ 'DICOM kaydı bulunamadı.' | t }}</p> }
    @for (study of (studies | search:query:['originalFileName', 'modality', 'studyDescription', 'clinicalNotes'] | paginate:searchPage:true:pageSize); track study.id) {
      <article class="dicom-record-card">
        <div class="dicom-record-main">
          <div class="dicom-file-icon"><i class="fa-solid fa-file-medical" aria-hidden="true"></i></div>
          <div class="dicom-record-info">
            <strong>{{ study.originalFileName }}</strong>
            <span><i class="fa-solid fa-id-card" aria-hidden="true"></i> {{ 'Kayıt numarası' | t }}: {{ study.id }}</span>
            <span class="dicom-status-row">
              <span class="dicom-status"><i class="fa-solid fa-circle" aria-hidden="true"></i> {{ study.modality || ('Modalite belirtilmemiş' | t) }}</span>
              <span class="dicom-status">{{ study.status }}</span>
            </span>
            <span>{{ study.studyDescription || ('Çalışma açıklaması yok' | t) }}</span>
            <time><i class="fa-regular fa-clock" aria-hidden="true"></i> {{ study.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
            @if (study.clinicalNotes) { <p class="dicom-note"><i class="fa-solid fa-notes-medical" aria-hidden="true"></i> <strong>{{ 'Doktor notu' | t }}:</strong> {{ study.clinicalNotes }}</p> }
          </div>
        </div>
        <div class="dicom-actions">
          <button type="button" class="dicom-action dicom-view" [disabled]="busy" (click)="openViewer(study)">
            <i class="fa-solid fa-eye" aria-hidden="true"></i> {{ 'Görüntüleyicide aç' | t }}
          </button>
          <button type="button" class="dicom-action dicom-details" [disabled]="busy" (click)="showDetails(study)"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> {{ 'Ayrıntıları getir' | t }}</button>
          <button type="button" class="dicom-action dicom-download" [disabled]="busy" (click)="download(study)"><i class="fa-solid fa-download" aria-hidden="true"></i> {{ 'Dosyayı indir' | t }}</button>
          @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
            <button type="button" class="dicom-action dicom-edit" [disabled]="busy" (click)="editNotes(study)"><i class="fa-solid fa-pen-to-square" aria-hidden="true"></i> {{ 'Notu düzenle' | t }}</button>
          }
          <button type="button" class="dicom-action dicom-analyze" [disabled]="busy" (click)="analyze(study)"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> {{ 'Metadata yorumunu iste' | t }}</button>
          <button type="button" class="dicom-action dicom-delete" [disabled]="busy" (click)="remove(study)"><i class="fa-solid fa-trash-can" aria-hidden="true"></i> {{ 'Sil' | t }}</button>
        </div>
        @if (detail?.id === study.id && detail; as item) {
          <div class="dicom-detail-grid">
            <p>{{ 'Çalışma UID' | t }}: {{ item.studyInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Seri UID' | t }}: {{ item.seriesInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>SOP UID: {{ item.sopInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Çalışma tarihi' | t }}: {{ item.studyDate || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Seri açıklaması' | t }}: {{ item.seriesDescription || ('Belirtilmemiş' | t) }}</p>
          </div>
        }
      </article>
    }
    @if (viewerUrl) {
      <app-dicom-viewer [url]="viewerUrl" [title]="viewerTitle" (closed)="closeViewer()" />
    }
    </section>
    </main>
  `,
  styles: [`
    :host { display:block; }
    .dicom-page { display:grid; gap:1.1rem; max-width:1100px; margin:0 auto; }
    .back-link { display:inline-flex; align-items:center; gap:.5rem; width:fit-content; font-weight:700; text-decoration:none; }
    .dicom-hero { display:flex; align-items:center; justify-content:space-between; gap:1.25rem; padding:clamp(1.25rem,3vw,1.75rem); border:1px solid var(--border); border-radius:16px; background:linear-gradient(135deg,var(--surface),color-mix(in srgb,var(--accent) 8%,var(--surface))); box-shadow:var(--card-shadow); }
    .dicom-hero h1 { display:flex; align-items:center; gap:.65rem; margin:.25rem 0 .45rem; font-size:clamp(1.55rem,4vw,2.15rem); letter-spacing:-.025em; }
    .dicom-hero h1 i { color:var(--accent); }
    .dicom-hero p { max-width:42rem; margin:.25rem 0 0; color:var(--muted); line-height:1.55; }
    .eyebrow { margin:0 0 .25rem; color:var(--accent); font-size:.72rem; font-weight:800; letter-spacing:.1em; }
    .dicom-upload-card, .dicom-records { display:grid; gap:.9rem; padding:clamp(1rem,3vw,1.35rem); border:1px solid var(--border); border-radius:14px; background:var(--surface); box-shadow:var(--card-shadow); }
    .dicom-upload-card { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .dicom-section-heading { grid-column:1/-1; display:flex; align-items:center; gap:.75rem; }
    .dicom-section-heading h2 { margin:0; }
    .dicom-section-icon { display:grid; place-items:center; width:2.8rem; height:2.8rem; flex:none; border-radius:10px; background:color-mix(in srgb,var(--accent) 13%,var(--surface)); color:var(--accent); font-size:1.05rem; }
    .dicom-upload-card label, .dicom-upload-card p, .dicom-upload-card .dicom-upload-progress { grid-column:1/-1; }
    .dicom-upload-card label[for], .dicom-upload-card select { grid-column:auto; }
    .dicom-upload-card input, .dicom-upload-card select { min-height:2.75rem; border-radius:9px; background:var(--page-bg); }
    .dicom-upload-button { justify-self:start; grid-column:1/-1; }
    .dicom-primary { display:inline-flex; align-items:center; justify-content:center; gap:.55rem; min-height:2.75rem; padding:.7rem 1rem; border:0; border-radius:9px; background:var(--primary-bg); color:var(--primary-text); box-shadow:0 8px 18px color-mix(in srgb,var(--accent) 18%,transparent); font-weight:800; }
    .dicom-hero .dicom-icon-button { width:2.75rem; min-width:2.75rem; min-height:2.75rem; padding:.7rem; }
    .dicom-primary:hover:not(:disabled) { filter:brightness(.96); transform:translateY(-1px); }
    .dicom-records { gap:.85rem; }
    .dicom-record-heading { justify-content:space-between; }
    .dicom-section-heading-copy { display:flex; align-items:center; gap:.75rem; }
    .dicom-list-toolbar { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:.75rem; padding:.75rem; border:1px solid var(--border); border-radius:10px; background:var(--page-bg); }
    .dicom-page-size { min-width:min(220px,100%); }
    .dicom-page-size select { min-height:2.55rem; border-radius:8px; }
    .dicom-alert { display:flex; align-items:center; gap:.55rem; margin:0; padding:.8rem 1rem; border:1px solid var(--alert-border); border-radius:9px; background:var(--alert-bg); color:var(--alert-text); }
    .dicom-record-card { display:grid; gap:.8rem; padding:1rem; border:1px solid var(--border); border-radius:12px; background:color-mix(in srgb,var(--page-bg) 42%,var(--surface)); box-shadow:0 2px 10px color-mix(in srgb,var(--text) 5%,transparent); }
    .dicom-record-main { display:flex; align-items:flex-start; gap:.85rem; }
    .dicom-file-icon { display:grid; place-items:center; width:3.25rem; height:3.25rem; flex:none; border-radius:12px; background:linear-gradient(145deg,color-mix(in srgb,var(--accent) 22%,var(--surface)),color-mix(in srgb,var(--accent) 7%,var(--surface))); color:var(--accent); font-size:1.25rem; }
    .dicom-record-info { display:grid; gap:.38rem; min-width:0; }
    .dicom-record-info > strong { font-size:1.02rem; overflow-wrap:anywhere; }
    .dicom-record-info > span, .dicom-record-info time { color:var(--muted); font-size:.88rem; overflow-wrap:anywhere; }
    .dicom-status-row { display:flex; flex-wrap:wrap; gap:.4rem; }
    .dicom-status { display:inline-flex; align-items:center; gap:.35rem; width:fit-content; padding:.18rem .55rem; border:1px solid var(--border); border-radius:999px; background:var(--surface); color:var(--text) !important; font-weight:700; }
    .dicom-status i { color:#16804a; font-size:.48rem; }
    .dicom-note { margin:.25rem 0 0; padding:.65rem .75rem; border-left:3px solid var(--accent); border-radius:6px; background:color-mix(in srgb,var(--accent) 7%,var(--surface)); color:var(--text); line-height:1.45; }
    .dicom-actions { display:flex; flex-wrap:nowrap; align-items:center; gap:.55rem; padding-top:.8rem; border-top:1px solid var(--border); }
    .dicom-action { display:inline-flex; align-items:center; justify-content:center; gap:.45rem; min-height:2.55rem; padding:.55rem .75rem; border:1px solid var(--border); border-radius:8px; background:var(--button-bg); color:var(--text); font-weight:750; box-shadow:0 1px 4px color-mix(in srgb,var(--text) 5%,transparent); }
    .dicom-action:hover:not(:disabled) { transform:translateY(-1px); }
    .dicom-view { border-color:color-mix(in srgb,var(--accent) 55%,var(--border)); background:color-mix(in srgb,var(--accent) 11%,var(--surface)); color:var(--accent); }
    .dicom-icon-button { width:2.55rem; min-width:2.55rem; height:2.55rem; min-height:2.55rem; padding:.55rem; box-shadow:0 1px 4px color-mix(in srgb,var(--text) 5%,transparent); }
    .dicom-details { border-color:color-mix(in srgb,#65758b 55%,var(--border)); }
    .dicom-download { border-color:color-mix(in srgb,#16804a 55%,var(--border)); background:color-mix(in srgb,#16804a 9%,var(--surface)); color:color-mix(in srgb,#16804a 82%,var(--text)); }
    .dicom-edit { border-color:color-mix(in srgb,#a3630d 55%,var(--border)); background:color-mix(in srgb,#a3630d 10%,var(--surface)); color:color-mix(in srgb,#a3630d 82%,var(--text)); }
    .dicom-analyze { border-color:color-mix(in srgb,#7c3aed 55%,var(--border)); background:color-mix(in srgb,#7c3aed 10%,var(--surface)); color:color-mix(in srgb,#7c3aed 80%,var(--text)); }
    .dicom-delete { justify-self:end; margin-left:0; border-color:color-mix(in srgb,var(--alert-border) 55%,var(--border)); background:var(--alert-bg); color:var(--alert-text); }
    .dicom-refresh { background:var(--surface); }
    .dicom-detail-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); gap:.6rem; padding:.8rem; border-radius:9px; background:var(--page-bg); }
    .dicom-detail-grid p { margin:0; padding:.55rem; border:1px solid var(--border); border-radius:7px; background:var(--surface); }
    .dicom-upload-progress { display:grid; gap:.35rem; }
    .dicom-upload-progress progress { width:100%; height:1rem; accent-color:var(--accent); }
    @media(max-width:760px) {
      .dicom-hero { align-items:flex-start; flex-direction:column; }
      .dicom-hero .dicom-primary { width:100%; }
      .dicom-hero .dicom-primary.dicom-icon-button { width:2.75rem; align-self:flex-end; }
      .dicom-upload-card { grid-template-columns:1fr; }
      .dicom-record-main { align-items:flex-start; }
      .dicom-actions { flex-wrap:wrap; }
      .dicom-action { width:auto; }
      .dicom-delete { margin-left:auto; }
    }
    @media(max-width:520px) {
      .dicom-page { gap:.75rem; }
      .dicom-hero, .dicom-upload-card, .dicom-records { border-radius:12px; }
      .dicom-record-main { display:grid; }
      .dicom-file-icon { width:2.8rem; height:2.8rem; }
      .dicom-actions { grid-template-columns:1fr; }
      .dicom-delete { width:100%; margin-left:0; }
      .dicom-list-toolbar { align-items:stretch; }
      .dicom-page-size { width:100%; }
      .dicom-refresh { width:100%; }
    }
  `]
})
export class DicomComponent implements OnInit {
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;
  patients: Patient[] = [];
  studies: DicomStudy[] = [];
  query = '';
  searchPage = 1;
  patientId = '';
  file: File | null = null;
  detail: DicomStudy | null = null;
  loading = false;
  patientsFailed = false;
  failed = false;
  busy = false;
  uploading = false;
  uploadProgress: number | null = null;
  uploadError = '';
  pageSize = 10;
  viewerUrl: string | null = null;
  viewerTitle = 'DICOM çalışma';

  constructor(
    public readonly auth: AuthService,
    private readonly api: DicomService,
    private readonly telecare: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly language: LanguageService,
  ) {}

  ngOnInit(): void {
    if (this.auth.session()?.role === 'Patient') this.patientId = this.auth.session()?.userId ?? '';
    else this.loadPatients();
    this.load();
  }
  load(): void {
    this.loading = true; this.failed = false;
    this.api.list().subscribe({
      next: items => { this.studies = items; this.loading = false; this.changeDetector.markForCheck(); },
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
  chooseFile(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) {
      this.file = target.files?.item(0) ?? null;
      this.uploadError = '';
      this.uploadProgress = null;
    }
  }
  changePageSize(size: number): void {
    this.pageSize = size;
    this.searchPage = 1;
  }
  openViewer(study: DicomStudy): void {
    if (this.busy) return;
    this.busy = true;
    this.api.download(study.id).subscribe({
      next: file => {
        this.showInViewer(file, study.originalFileName);
        this.busy = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  private showInViewer(file: Blob, title: string): void {
    if (this.viewerUrl) URL.revokeObjectURL(this.viewerUrl);
    this.viewerUrl = URL.createObjectURL(file);
    this.viewerTitle = title;
  }
  closeViewer(): void {
    if (this.viewerUrl) {
      URL.revokeObjectURL(this.viewerUrl);
      this.viewerUrl = null;
    }
  }
  upload(): void {
    if (this.busy || !this.file || !this.patientId) return;
    if (this.file.size === 0 || this.file.size > 100 * 1024 * 1024) {
      this.toastr.error(this.language.translate('Dosya boş olmamalı ve 100 MiB boyutunu aşmamalıdır.'));
      return;
    }
    this.busy = true;
    this.uploading = true;
    this.uploadProgress = 0;
    this.uploadError = '';
    this.api.upload(this.patientId, this.file).subscribe({
      next: event => {
        if (event.type === HttpEventType.UploadProgress) {
          this.uploadProgress = event.total ? Math.round(event.loaded / event.total * 100) : null;
        } else if (event.type === HttpEventType.Response) {
          if (!event.body) {
            this.uploadError = this.language.translate('Sunucudan yükleme yanıtı alınamadı.');
            this.busy = false;
            this.uploading = false;
            this.uploadProgress = null;
            this.changeDetector.markForCheck();
            return;
          }
          this.busy = false;
          this.uploading = false;
          this.uploadProgress = null;
          this.file = null;
          if (this.fileInput) this.fileInput.nativeElement.value = '';
          this.toastr.success(this.language.translate('DICOM kaydı yüklendi.'));
          this.load();
        }
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.busy = false;
        this.uploading = false;
        this.uploadProgress = null;
        this.uploadError = this.uploadErrorMessage(error);
        this.changeDetector.markForCheck();
      }
    });
  }
  private uploadErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return this.language.translate('DICOM yüklemesi tamamlanamadı.');
    if (error.status === 0) return this.language.translate('API sunucusuna ulaşılamıyor. Sunucunun çalıştığını kontrol edin.');
    if (error.status === 401) return this.language.translate('Oturum geçersiz veya süresi dolmuş.');
    if (error.status === 403) return this.language.translate('Bu işlem için hesabınızın yetkisi yok.');
    if (typeof error.error?.detail === 'string') return this.language.translate(error.error.detail);
    if (typeof error.error?.title === 'string') return this.language.translate(error.error.title);
    return this.language.translate('DICOM dosyası yüklenemedi. Lütfen yeniden deneyin.');
  }
  showDetails(study: DicomStudy): void {
    if (this.busy) return;
    this.busy = true; this.detail = null;
    this.api.get(study.id).subscribe({
      next: item => { this.detail = item; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  download(study: DicomStudy): void {
    if (this.busy) return;
    this.busy = true;
    this.api.download(study.id).subscribe({
      next: file => {
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url; link.download = study.originalFileName; link.click();
        URL.revokeObjectURL(url);
        this.busy = false; this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async editNotes(study: DicomStudy): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Doktor notu'), input: 'textarea', inputValue: study.clinicalNotes ?? '',
      showCancelButton: true, confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed || this.busy) return;
    const notes = typeof result.value === 'string' ? result.value.trim() : '';
    this.busy = true;
    this.api.update(study.id, notes || null).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Doktor notu kaydedildi.')); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async remove(study: DicomStudy): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('DICOM kaydı silinsin mi?'), text: this.language.translate('Radyoloji siparişine bağlı kayıtlar silinemez.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Sil'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.api.delete(study.id).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Kayıt silindi.')); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async analyze(study: DicomStudy): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Metadata yorumu istensin mi?'),
      text: this.language.translate('Sağlık bilgileri içerebilen DICOM metadata, sunucuda yapılandırılan yapay zekâ servisine gönderilir. Görüntü analiz edilmez; sonuç tanı değildir.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Gönder'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.api.analyze(study.id).subscribe({
      next: value => {
        this.busy = false;
        void Swal.fire({
          title: this.language.translate('Metadata yorumu (tanı değildir)'),
          text: `${this.language.translate('Görüntü/piksel verisi analiz edilmemiştir; bir uzman değerlendirmesi gerekir.')}\n\n${value.analysisResult}`,
          icon: 'info',
          confirmButtonText: this.language.translate('Kapat')
        });
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

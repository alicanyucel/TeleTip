import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AiAnalysis, Patient } from '../../models/telecare.model';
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
    <a routerLink="/dashboard">← {{ 'Genel bakış' | t }}</a>
    <h1>{{ 'DICOM kayıtları' | t }}</h1>
    <p>{{ 'DICOM kayıtlarını görüntüleyebilir, indirebilir ve silebilirsiniz. Doktorlar çalışma notlarını güncelleyebilir; görüntüler tanı yerine geçmez.' | t }}</p>
    <form class="form-card" #uploadForm="ngForm" (ngSubmit)="uploadForm.valid && upload()">
      <h2>{{ 'DICOM dosyası yükle' | t }}</h2>
      @if (auth.session()?.role === 'Doctor') {
        @if (patientsFailed) { <p role="alert">{{ 'Hasta listesi yüklenemedi.' | t }} <button type="button" (click)="loadPatients()">{{ 'Tekrar dene' | t }}</button></p> }
        <label>{{ 'Hasta' | t }}<select name="patientId" [(ngModel)]="patientId" required>
          <option value="">{{ 'Hasta seçin' | t }}</option>
          @for (patient of patients; track patient.id) {
            <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option>
          }
        </select></label>
      }
      <label>{{ 'DICOM dosyası' | t }}<input #fileInput type="file" accept=".dcm,application/dicom" (change)="chooseFile($event)"></label>
      <p>{{ 'En fazla 100 MiB; sunucu dosya biçimini doğrular.' | t }}</p>
      <button type="submit" [disabled]="busy || !file || uploadForm.invalid || patientsFailed">{{ 'Yükle' | t }}</button>
    </form>
    @if (loading) { <p>{{ 'Kayıtlar yükleniyor…' | t }}</p> }
    <div class="toolbar">
      <label>Sayfa boyutu
        <select [(ngModel)]="pageSize" name="pageSize" (ngModelChange)="changePageSize($event)">
          <option [ngValue]="10">10 kayıt</option>
          <option [ngValue]="25">25 kayıt</option>
          <option [ngValue]="50">50 kayıt</option>
        </select>
      </label>
    </div>
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [pageSize]="pageSize" [count]="(studies | search:query:['originalFileName', 'modality', 'studyDescription', 'clinicalNotes']).length" />
    @if (failed) { <p role="alert">{{ 'Kayıtlar yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (!loading && !failed && studies.length === 0) { <p>{{ 'DICOM kaydı bulunamadı.' | t }}</p> }
    @for (study of (studies | search:query:['originalFileName', 'modality', 'studyDescription', 'clinicalNotes'] | paginate:searchPage:true:pageSize); track study.id) {
      <article class="card list-item">
        <strong>{{ study.originalFileName }}</strong>
        <span>{{ 'Kayıt numarası' | t }}: {{ study.id }}</span>
        <span>{{ study.modality || ('Modalite belirtilmemiş' | t) }} · {{ study.status }}</span>
        <span>{{ study.studyDescription || ('Çalışma açıklaması yok' | t) }}</span>
        <time>{{ study.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
        @if (study.clinicalNotes) { <p>{{ 'Doktor notu' | t }}: {{ study.clinicalNotes }}</p> }
        <div class="toolbar">
          <button type="button" [disabled]="busy" (click)="openViewer(study)">Görüntüleyicide aç</button>
          <button type="button" [disabled]="busy" (click)="showDetails(study)">{{ 'Ayrıntıları getir' | t }}</button>
          <button type="button" [disabled]="busy" (click)="download(study)">{{ 'Dosyayı indir' | t }}</button>
          @if (auth.session()?.role === 'Doctor') {
            <button type="button" [disabled]="busy" (click)="editNotes(study)">{{ 'Notu düzenle' | t }}</button>
          }
          <button type="button" [disabled]="busy" (click)="analyze(study)">{{ 'Metadata yorumunu iste' | t }}</button>
          <button type="button" [disabled]="busy" (click)="remove(study)">{{ 'Kaydı sil' | t }}</button>
        </div>
        @if (detail?.id === study.id && detail; as item) {
          <div>
            <p>{{ 'Çalışma UID' | t }}: {{ item.studyInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Seri UID' | t }}: {{ item.seriesInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>SOP UID: {{ item.sopInstanceUid || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Çalışma tarihi' | t }}: {{ item.studyDate || ('Belirtilmemiş' | t) }}</p>
            <p>{{ 'Seri açıklaması' | t }}: {{ item.seriesDescription || ('Belirtilmemiş' | t) }}</p>
          </div>
        }
        @if (analysisStudyId === study.id && analysis; as result) {
          <div role="status">
            <strong>{{ 'Metadata yorumu (tanı değildir)' | t }}</strong>
            <p>{{ 'Görüntü/piksel verisi analiz edilmemiştir; bir uzman değerlendirmesi gerekir.' | t }}</p>
            <p>{{ result.analysisResult }}</p>
          </div>
        }
      </article>
    }
    @if (viewerUrl) {
      <app-dicom-viewer [url]="viewerUrl" [title]="viewerTitle" (closed)="closeViewer()" />
    }
  `
})
export class DicomComponent implements OnInit {
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;
  patients: Patient[] = [];
  studies: DicomStudy[] = [];
  query = '';
  searchPage = 1;
  patientId = '';
  file: File | null = null;
  analysis: AiAnalysis | null = null;
  analysisStudyId: string | null = null;
  detail: DicomStudy | null = null;
  loading = false;
  patientsFailed = false;
  failed = false;
  busy = false;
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
    if (target instanceof HTMLInputElement) this.file = target.files?.item(0) ?? null;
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
        if (this.viewerUrl) URL.revokeObjectURL(this.viewerUrl);
        this.viewerUrl = URL.createObjectURL(file);
        this.viewerTitle = study.originalFileName;
        this.busy = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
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
    this.api.upload(this.patientId, this.file).subscribe({
      next: () => {
        this.busy = false; this.file = null;
        if (this.fileInput) this.fileInput.nativeElement.value = '';
        this.toastr.success(this.language.translate('DICOM kaydı yüklendi.')); this.load();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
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
    this.busy = true; this.analysis = null; this.analysisStudyId = null;
    this.api.analyze(study.id).subscribe({
      next: value => { this.analysis = value; this.analysisStudyId = study.id; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

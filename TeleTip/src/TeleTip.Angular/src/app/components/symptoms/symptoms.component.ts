import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { Symptom, SymptomRequest } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-symptoms',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchPipe, SearchBoxComponent],
  template: `
    <a href="/dashboard">← Genel bakış</a>
    <h1>Belirtilerim</h1>
    <p class="notice">Bu kayıtlar tanı veya acil durum değerlendirmesi değildir. Acil durumlarda yerel acil yardım hattını arayın.</p>
    <section class="form-card">
      <h2>{{ editingId ? 'Belirtiyi düzenle' : 'Belirti ekle' }}</h2>
      <form #form="ngForm" (ngSubmit)="form.valid && save()">
        <label>Belirti<input name="symptom" [(ngModel)]="symptom" required maxlength="120"></label>
        <label>Şiddet (1–10)<input type="number" name="severity" [(ngModel)]="severity" required min="1" max="10" step="1"></label>
        <label>Not<textarea name="notes" [(ngModel)]="notes" maxlength="2000" rows="3"></textarea></label>
        <label>Bildirim zamanı<input type="datetime-local" name="reportedAt" [(ngModel)]="reportedAt" required></label>
        <div class="toolbar">
          <button type="submit" class="primary" [disabled]="form.invalid || saving">Kaydet</button>
          <button *ngIf="editingId" type="button" (click)="reset()">Vazgeç</button>
        </div>
      </form>
    </section>
    <h2>Son 30 gün</h2>
    <app-search-box [(query)]="query" [pageOnly]="true" [count]="(items | search:query:['symptom', 'notes']).length" />
    <p *ngIf="loading">Belirtiler yükleniyor…</p>
    <p *ngIf="failed" role="alert">Belirtiler yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p>
    <p *ngIf="!loading && !failed && items.length === 0">Kayıt bulunamadı.</p>
    <article class="card list-item" *ngFor="let item of (items | search:query:['symptom', 'notes'])">
      <strong>{{ item.symptom }}</strong>
      <span>Şiddet: {{ item.severity }}/10</span>
      <span *ngIf="item.notes">{{ item.notes }}</span>
      <time>{{ item.reportedAtUtc | date:'dd.MM.yyyy HH:mm' }}</time>
      <div class="toolbar">
        <button type="button" (click)="edit(item)" [disabled]="saving">Düzenle</button>
        <button type="button" (click)="remove(item)" [disabled]="saving">Sil</button>
      </div>
    </article>
    <div class="toolbar">
      <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
      <span>Sayfa {{ page }} · {{ total }} kayıt</span>
      <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
    </div>
  `
})
export class SymptomsComponent implements OnInit {
  items: Symptom[] = [];
  query = '';
  symptom = '';
  severity = 1;
  notes = '';
  reportedAt = this.localDateTime(new Date());
  editingId: string | null = null;
  page = 1;
  pageSize = 50;
  total = 0;
  loading = false;
  saving = false;
  failed = false;

  constructor(
    private readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    const patientId = this.auth.session()?.userId;
    if (!patientId) { this.failed = true; return; }
    const now = new Date();
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    this.loading = true;
    this.failed = false;
    this.api.symptoms(patientId, start.toISOString(), now.toISOString(), this.page).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.items = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  save(): void {
    const patientId = this.auth.session()?.userId;
    const date = new Date(this.reportedAt);
    if (!patientId || this.saving) return;
    if (!this.symptom.trim() || !Number.isInteger(this.severity) || this.severity < 1 || this.severity > 10 || Number.isNaN(date.getTime()) || date.getTime() > Date.now()) {
      this.toastr.error('Belirti, şiddet ve bildirim zamanını kontrol edin.');
      return;
    }
    const request: SymptomRequest = {
      symptom: this.symptom.trim(), severity: this.severity, notes: this.notes.trim() || null, reportedAtUtc: date.toISOString()
    };
    this.saving = true;
    const operation = this.editingId
      ? this.api.updateSymptom(patientId, this.editingId, request)
      : this.api.createSymptom(patientId, request);
    operation.subscribe({
      next: () => { this.saving = false; this.reset(); this.page = 1; this.toastr.success('Belirti kaydedildi.'); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }

  edit(item: Symptom): void {
    this.editingId = item.id; this.symptom = item.symptom; this.severity = item.severity;
    this.notes = item.notes ?? ''; this.reportedAt = this.localDateTime(new Date(item.reportedAtUtc));
  }

  async remove(item: Symptom): Promise<void> {
    const patientId = this.auth.session()?.userId;
    if (!patientId || this.saving) return;
    const result = await Swal.fire({ title: 'Bu kayıt silinsin mi?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed) return;
    this.saving = true;
    this.api.deleteSymptom(patientId, item.id).subscribe({
      next: () => { this.saving = false; if (this.editingId === item.id) this.reset(); this.page = 1; this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }

  reset(): void {
    this.editingId = null; this.symptom = ''; this.severity = 1; this.notes = ''; this.reportedAt = this.localDateTime(new Date());
  }

  private localDateTime(date: Date): string {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
}

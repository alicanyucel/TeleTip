import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { ConsultationWorkflowService, ReadinessChecklist, ReadinessRequest } from '../../services/consultation-workflow.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

const EMPTY_CHECKLIST: ReadinessRequest = {
  patientIdentityConfirmed: false,
  patientLocationConfirmed: false,
  privacyAndAbilityToSpeakConfirmed: false,
  emergencyPlanReviewed: false,
  relevantRecordsReviewed: false,
  audioVideoConnectionChecked: false
};

@Component({
  selector: 'app-consultation-readiness',
  imports: [DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <section>
      <h2>Görüşme hazırlık kontrolü</h2>
      <p>Yalnızca gerçekten kontrol ettiğiniz maddeleri işaretleyin. Bu kayıt hukuki onamı veya klinik değerlendirmenin yapıldığını kanıtlamaz.</p>
      @if (status === 0 || status === 1) {
        <form class="form-card" (ngSubmit)="save()">
          <label><input type="checkbox" name="identity" [(ngModel)]="checklist.patientIdentityConfirmed"> Hasta kimliği kontrol edildi</label>
          <label><input type="checkbox" name="location" [(ngModel)]="checklist.patientLocationConfirmed"> Hastanın konumu kontrol edildi</label>
          <label><input type="checkbox" name="privacy" [(ngModel)]="checklist.privacyAndAbilityToSpeakConfirmed"> Mahremiyet ve konuşma imkânı kontrol edildi</label>
          <label><input type="checkbox" name="emergency" [(ngModel)]="checklist.emergencyPlanReviewed"> Acil durum planı gözden geçirildi</label>
          <label><input type="checkbox" name="records" [(ngModel)]="checklist.relevantRecordsReviewed"> İlgili kayıtlar gözden geçirildi</label>
          <label><input type="checkbox" name="connection" [(ngModel)]="checklist.audioVideoConnectionChecked"> Ses ve görüntü bağlantısı kontrol edildi</label>
          <button type="submit" [disabled]="saving || loading || saveFailed">Kontrol kaydı oluştur</button>
        </form>
      }
      @if (saveFailed) { <p role="alert">Kayıt sonucu doğrulanamadı. Tekrar göndermeden önce geçmişi kontrol edin.</p> }
      <button type="button" [disabled]="loading || saving" (click)="load()">Kontrol geçmişini getir</button>
      @if (loading) { <p>Geçmiş yükleniyor…</p> }
      @if (failed) { <p role="alert">Kontrol geçmişi yüklenemedi.</p> }
      @if (loaded && history.length === 0) { <p>Kontrol kaydı yok.</p> }
      @if (loaded) {
        <app-search-box label="Kontrol geçmişinde ara" [(query)]="query" [(page)]="searchPage" [paginate]="true"
          [count]="(history | search:query:['reviewedAtUtc']).length" />
      }
      @for (item of (history | search:query:['reviewedAtUtc'] | paginate:searchPage); track item.id) {
        <article class="card">
          <p>{{ item.reviewedAtUtc | date:'dd.MM.yyyy HH:mm' }} · Sürüm {{ item.checklistVersion }}</p>
          <p>Kimlik: {{ answer(item.patientIdentityConfirmed) }} · Konum: {{ answer(item.patientLocationConfirmed) }}</p>
          <p>Mahremiyet: {{ answer(item.privacyAndAbilityToSpeakConfirmed) }} · Acil durum planı: {{ answer(item.emergencyPlanReviewed) }}</p>
          <p>Kayıtlar: {{ answer(item.relevantRecordsReviewed) }} · Ses/görüntü: {{ answer(item.audioVideoConnectionChecked) }}</p>
        </article>
      }
    </section>
  `
})
export class ConsultationReadinessComponent implements OnChanges {
  @Input({ required: true }) consultationId = '';
  @Input({ required: true }) status = 0;
  checklist: ReadinessRequest = { ...EMPTY_CHECKLIST };
  history: ReadinessChecklist[] = [];
  query = '';
  searchPage = 1;
  loading = false;
  saving = false;
  loaded = false;
  failed = false;
  saveFailed = false;
  private revision = 0;

  constructor(private readonly api: ConsultationWorkflowService, private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef) {}

  ngOnChanges(changes: SimpleChanges): void {
    this.revision++;
    this.history = [];
    this.loaded = false;
    this.failed = false;
    if (changes['consultationId']) { this.checklist = { ...EMPTY_CHECKLIST }; this.saveFailed = false; }
  }
  answer(value: boolean): string { return value ? 'İşaretlendi' : 'İşaretlenmedi'; }
  load(): void {
    if (this.loading || this.saving) return;
    this.loading = true; this.failed = false; this.loaded = false; this.history = [];
    const revision = this.revision;
    this.api.readinessHistory(this.consultationId).subscribe({
      next: items => {
        this.loading = false;
        if (revision === this.revision) { this.history = items; this.loaded = true; this.saveFailed = false; }
        this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; if (revision === this.revision) this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  save(): void {
    if (this.saving || this.loading || this.saveFailed || (this.status !== 0 && this.status !== 1)) return;
    this.saving = true; this.saveFailed = false;
    const revision = this.revision;
    this.api.submitReadiness(this.consultationId, { ...this.checklist }).subscribe({
      next: () => {
        this.saving = false;
        if (revision === this.revision) {
          this.checklist = { ...EMPTY_CHECKLIST };
          this.toastr.success('Hazırlık kontrolü kaydedildi.');
          this.load();
        }
        this.changeDetector.markForCheck();
      },
      error: () => { this.saving = false; if (revision === this.revision) this.saveFailed = true; this.changeDetector.markForCheck(); }
    });
  }
}

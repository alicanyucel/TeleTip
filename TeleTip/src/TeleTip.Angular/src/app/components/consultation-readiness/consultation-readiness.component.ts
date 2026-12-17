import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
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
  imports: [TranslatePipe, DatePipe, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <section>
      <h2>{{ 'Görüşme hazırlık kontrolü' | t }}</h2>
      <p>{{ 'Yalnızca gerçekten kontrol ettiğiniz maddeleri işaretleyin. Bu kayıt hukuki onamı veya klinik değerlendirmenin yapıldığını kanıtlamaz.' | t }}</p>
      @if (status === 0 || status === 1) {
        <form class="form-card" (ngSubmit)="save()">
          <label><input type="checkbox" name="identity" [(ngModel)]="checklist.patientIdentityConfirmed"> {{ 'Hasta kimliği kontrol edildi' | t }}</label>
          <label><input type="checkbox" name="location" [(ngModel)]="checklist.patientLocationConfirmed"> {{ 'Hastanın konumu kontrol edildi' | t }}</label>
          <label><input type="checkbox" name="privacy" [(ngModel)]="checklist.privacyAndAbilityToSpeakConfirmed"> {{ 'Mahremiyet ve konuşma imkânı kontrol edildi' | t }}</label>
          <label><input type="checkbox" name="emergency" [(ngModel)]="checklist.emergencyPlanReviewed"> {{ 'Acil durum planı gözden geçirildi' | t }}</label>
          <label><input type="checkbox" name="records" [(ngModel)]="checklist.relevantRecordsReviewed"> {{ 'İlgili kayıtlar gözden geçirildi' | t }}</label>
          <label><input type="checkbox" name="connection" [(ngModel)]="checklist.audioVideoConnectionChecked"> {{ 'Ses ve görüntü bağlantısı kontrol edildi' | t }}</label>
          <button type="submit" [disabled]="saving || loading || saveFailed">{{ 'Kontrol kaydı oluştur' | t }}</button>
        </form>
      }
      @if (saveFailed) { <p role="alert">{{ 'Kayıt sonucu doğrulanamadı. Tekrar göndermeden önce geçmişi kontrol edin.' | t }}</p> }
      <button type="button" [disabled]="loading || saving" (click)="load()">{{ 'Kontrol geçmişini getir' | t }}</button>
      @if (loading) { <p>{{ 'Geçmiş yükleniyor…' | t }}</p> }
      @if (failed) { <p role="alert">{{ 'Kontrol geçmişi yüklenemedi.' | t }}</p> }
      @if (loaded && history.length === 0) { <p>{{ 'Kontrol kaydı yok.' | t }}</p> }
      @if (loaded) {
        <app-search-box [label]="('Kontrol geçmişinde ara' | t)" [(query)]="query" [(page)]="searchPage" [paginate]="true"
          [count]="(history | search:query:['reviewedAtUtc']).length" />
      }
      @for (item of (history | search:query:['reviewedAtUtc'] | paginate:searchPage); track item.id) {
        <article class="card">
          <p>{{ item.reviewedAtUtc | date:'dd.MM.yyyy HH:mm' }} · {{ 'Sürüm' | t }} {{ item.checklistVersion }}</p>
          <p>{{ 'Kimlik:' | t }} {{ answer(item.patientIdentityConfirmed) }} · {{ 'Konum:' | t }} {{ answer(item.patientLocationConfirmed) }}</p>
          <p>{{ 'Mahremiyet:' | t }} {{ answer(item.privacyAndAbilityToSpeakConfirmed) }} · {{ 'Acil durum planı:' | t }} {{ answer(item.emergencyPlanReviewed) }}</p>
          <p>{{ 'Kayıtlar:' | t }} {{ answer(item.relevantRecordsReviewed) }} · {{ 'Ses/görüntü:' | t }} {{ answer(item.audioVideoConnectionChecked) }}</p>
        </article>
      }
    </section>
  `
})
export class ConsultationReadinessComponent implements OnChanges {
  private readonly language = inject(LanguageService);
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
  answer(value: boolean): string { return value ? this.language.translate('İşaretlendi') : this.language.translate('İşaretlenmedi'); }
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
          this.toastr.success(this.language.translate('Hazırlık kontrolü kaydedildi.'));
          this.load();
        }
        this.changeDetector.markForCheck();
      },
      error: () => { this.saving = false; if (revision === this.revision) this.saveFailed = true; this.changeDetector.markForCheck(); }
    });
  }
}

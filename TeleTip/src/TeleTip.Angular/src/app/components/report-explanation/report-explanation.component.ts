import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { PatientReportExplanation, PatientReportExplanationService } from '../../services/patient-report-explanation.service';

@Component({
  selector: 'app-report-explanation',
  imports: [TranslatePipe],
  styles: [`
    :host { display:block; }
    .explanation { display:grid; gap:.5rem; padding:.85rem; border:1px solid var(--border); border-radius:10px; background:var(--page-bg); }
    .actions { display:flex; flex-wrap:wrap; gap:.5rem; }
    .text { white-space:pre-wrap; overflow-wrap:anywhere; }
    .notice { padding:.65rem; background:var(--notice-bg); border-left:3px solid var(--notice-border); }
  `],
  template: `
    @if (auth.session()?.role === 'Patient' || auth.session()?.role === 'Doctor') {
      <section class="explanation" [attr.aria-label]="('Raporun sade dil açıklaması' | t)">
        <h3>{{ 'Raporu sade dille açıkla' | t }}</h3>
        @if (loading) { <p role="status">{{ 'Açıklama yükleniyor…' | t }}</p> }
        @if (error) { <p role="alert">{{ error }}</p> }
        @if (message) { <p>{{ message }}</p> }
        @if (explanation; as item) {
          <p class="text">{{ item.plainLanguageText }}</p>
          <p class="notice">{{ item.disclaimer }}</p>
          @if (auth.session()?.role === 'Doctor' && item.status !== 'Approved') {
            <p>{{ 'Taslak hastaya gösterilmez. Raporun içeriğini doğruladıktan sonra onaylayın.' | t }}</p>
            <button type="button" (click)="approve()" [disabled]="loading">{{ 'Hastaya görünür hale getir' | t }}</button>
          }
        }
        @if (auth.session()?.role === 'Doctor') {
          <div class="actions">
            <button type="button" (click)="generate()" [disabled]="loading">
              {{ explanation ? ('Yeni taslak oluştur' | t) : ('Sadeleştirme taslağı oluştur' | t) }}
            </button>
            @if (explanation?.status === 'Approved') { <span>{{ 'Onaylı açıklama hastaya sunulabilir.' | t }}</span> }
          </div>
          <small>{{ 'Yalnızca raporun yazarı olan doktor taslak oluşturabilir ve onaylayabilir. Rapor değişirse yeni taslak gerekir.' | t }}</small>
        }
        @if (auth.session()?.role === 'Patient' && !loading && !explanation && !error) {
          <p>{{ 'Bu rapor için henüz güncel ve doktor onaylı sade açıklama yok.' | t }}</p>
        }
      </section>
    }
  `
})
export class ReportExplanationComponent implements OnChanges {
  private readonly language = inject(LanguageService);
  @Input({ required: true }) reportId = '';
  explanation: PatientReportExplanation | null = null;
  loading = false;
  error = '';
  message = '';

  constructor(
    public readonly auth: AuthService,
    private readonly api: PatientReportExplanationService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnChanges(): void { this.load(); }

  load(): void {
    if (!this.reportId || !['Doctor', 'Patient'].includes(this.auth.session()?.role ?? '')) return;
    this.loading = true; this.error = ''; this.message = '';
    this.api.get(this.reportId).subscribe({
      next: result => { this.explanation = result; this.loading = false; this.changed(); },
      error: (error: unknown) => {
        this.explanation = null;
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.message = this.language.translate('Güncel, doktor onaylı açıklama bulunamadı.');
        } else if (error instanceof HttpErrorResponse && error.status === 409 && this.auth.session()?.role === 'Doctor') {
          this.message = this.language.translate('Taslak yok veya kaynak rapor değişmiş. Yeni bir taslak oluşturun ve tekrar kontrol edin.');
        } else {
          this.error = this.language.translate('Açıklama yüklenemedi. Yetkinizi ve bağlantınızı kontrol edip tekrar deneyin.');
        }
        this.loading = false; this.changed();
      }
    });
  }

  generate(): void {
    if (this.auth.session()?.role !== 'Doctor' || this.loading) return;
    this.loading = true; this.error = ''; this.message = '';
    this.api.generate(this.reportId).subscribe({
      next: result => { this.explanation = result; this.loading = false; this.message = this.language.translate('Taslak oluşturuldu. Hastaya gösterilmeden önce doktor onayı gerekir.'); this.changed(); },
      error: () => { this.loading = false; this.error = this.language.translate('Taslak oluşturulamadı. Yalnızca raporun yazarı işlem yapabilir; daha sonra tekrar deneyin.'); this.changed(); }
    });
  }

  approve(): void {
    if (this.auth.session()?.role !== 'Doctor' || this.loading || !this.explanation) return;
    this.loading = true; this.error = ''; this.message = '';
    this.api.approve(this.reportId).subscribe({
      next: result => { this.explanation = result; this.loading = false; this.message = this.language.translate('Açıklama onaylandı; hastaya sunulabilir.'); this.changed(); },
      error: (error: unknown) => {
        this.loading = false;
        this.error = error instanceof HttpErrorResponse && error.status === 409
          ? this.language.translate('Rapor taslak oluşturulduktan sonra değişmiş. Hastaya sunulması için yeni taslak oluşturup yeniden onaylayın.')
          : this.language.translate('Açıklama onaylanamadı. Yalnızca raporun yazarı onaylayabilir.');
        this.changed();
      }
    });
  }

  private changed(): void { this.changeDetector.markForCheck(); }
}

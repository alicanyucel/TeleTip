import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import {
  PersonalityAssessmentDefinition,
  PersonalityAssessmentResult,
  PersonalityQuestion,
  PersonalityAssessmentService
} from '../../services/personality-assessment.service';
import { LanguageService } from '../../services/language.service';

@Component({
  selector: 'app-personality-assessment',
  imports: [DatePipe, RouterLink],
  styles: [`
    :host { display:block; }
    .assessment { display:grid; gap:1rem; max-width:900px; margin:0 auto; }
    .hero, .panel, .result-card { padding:clamp(1rem, 3vw, 1.6rem); border:1px solid var(--border); border-radius:18px; background:var(--surface); box-shadow:var(--card-shadow); }
    .hero { background:linear-gradient(135deg, var(--surface), color-mix(in srgb, #39a7b9 12%, var(--surface))); }
    .eyebrow { color:var(--accent); font-size:.75rem; font-weight:750; letter-spacing:.09em; }
    h1, h2, h3, p { margin-top:0; }
    .muted, .hero p, .description { color:var(--muted); line-height:1.55; }
    .notice { padding:.9rem 1rem; border-left:4px solid var(--notice-border); border-radius:8px; background:var(--notice-bg); line-height:1.5; }
    .toolbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.75rem; }
    .progress-copy { color:var(--muted); font-size:.92rem; }
    .progress-track { height:.65rem; overflow:hidden; border-radius:999px; background:var(--page-bg); }
    .progress-fill { height:100%; border-radius:inherit; background:linear-gradient(90deg, #39a7b9, var(--accent)); transition:width .2s ease; }
    .question-list { display:grid; gap:.8rem; }
    .question { padding:1rem; border:1px solid var(--border); border-radius:14px; background:var(--page-bg); }
    .question h3 { margin:0 0 .85rem; font-size:1rem; line-height:1.5; }
    .question-number { display:inline-grid; place-items:center; width:1.8rem; height:1.8rem; margin-right:.45rem; border-radius:50%; background:color-mix(in srgb, var(--accent) 12%, var(--surface)); color:var(--accent); font-size:.8rem; }
    .choices { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:.45rem; }
    .choice { min-height:3.3rem; padding:.45rem; border:1px solid var(--input-border); border-radius:10px; background:var(--surface); color:var(--text); font-size:.82rem; line-height:1.25; }
    .choice:hover { border-color:var(--accent); }
    .choice.selected { border-color:var(--accent); background:color-mix(in srgb, var(--accent) 12%, var(--surface)); box-shadow:inset 0 0 0 1px var(--accent); font-weight:700; }
    .actions { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.65rem; }
    .actions button, .start-button { min-height:2.8rem; padding:.65rem 1rem; border:1px solid var(--input-border); border-radius:10px; background:var(--button-bg); color:var(--text); font-weight:650; }
    .actions button.primary, .start-button { border-color:transparent; background:var(--primary-bg); color:var(--primary-text); }
    .pagination-wrap { display:grid; gap:.55rem; margin:.4rem 0 1rem; }
    .pagination-label { color:var(--muted); font-size:.84rem; font-weight:650; }
    .pagination { display:flex; gap:.4rem; overflow-x:auto; padding:.25rem .1rem .65rem; scrollbar-color:var(--accent) var(--page-bg); }
    .page-button { display:grid; place-items:center; flex:0 0 2.45rem; width:2.45rem; height:2.45rem; border:1px solid var(--border); border-radius:50%; background:var(--page-bg); color:var(--text); font-weight:700; }
    .page-button:hover { border-color:var(--accent); }
    .page-button.current { border-color:var(--accent); background:var(--accent); color:#fff; box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
    .page-button.completed:not(.current) { border-color:var(--accent); color:var(--accent); }
    .page-button.completed:not(.current)::after { content:""; position:absolute; width:.34rem; height:.34rem; margin:1.75rem 0 0 1.75rem; border-radius:50%; background:var(--accent); }
    .page-button { position:relative; }
    button:disabled { cursor:not-allowed; opacity:.58; }
    .error { color:var(--danger); }
    .result-grid { display:grid; gap:.8rem; }
    .result-card { box-shadow:none; }
    .score-row { display:grid; gap:.45rem; margin:.9rem 0; }
    .score-head { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.35rem; }
    .score-track { height:.75rem; overflow:hidden; border-radius:999px; background:var(--page-bg); }
    .score-fill { height:100%; border-radius:inherit; background:linear-gradient(90deg, #39a7b9, var(--accent)); }
    @media(max-width:640px) {
      .choices { grid-template-columns:1fr; }
      .choice { display:flex; align-items:center; min-height:2.8rem; text-align:left; }
      .actions button { flex:1 1 8rem; }
    }
    @media(prefers-reduced-motion:reduce) { .progress-fill { transition:none; } }
  `],
  template: `
    <main class="assessment">
      <header class="hero">
        <span class="eyebrow">{{ translate('ÖZÜNÜ TANI') }}</span>
        <h1>{{ translate(definition?.title ?? 'Kişilik Eğilimleri Öz Değerlendirmesi') }}</h1>
        <p>{{ translate(definition?.description ?? 'Bu kısa açıklamalarla günlük hayattaki tercihlerini ve eğilimlerini keşfet.') }}</p>
        @if (definition) {
          <p class="muted">{{ definition.questionCount }} {{ translate('soru') }} · {{ translate('Yaklaşık') }} {{ definition.estimatedMinutes }} {{ translate('dakika') }}</p>
        }
      </header>

      <p class="notice"><strong>{{ translate('Kendini keşfetmeye hazır mısın?') }}</strong> {{ translate('Bu değerlendirme, günlük hayattaki eğilimlerini fark etmene yardımcı olur. Soruları içtenlikle yanıtla; tamamladığında yanıtlarına dayalı kişisel özetini göreceksin. Yanıtların hesabına kaydedilir ve istediğin zaman yeniden çözebilirsin.') }}</p>

      @if (!auth.session() || auth.isDemo()) {
        <section class="panel">
          @if (!auth.session()) {
            <p>{{ translate('Bu testi kullanmak için hesabına giriş yap.') }}</p>
            <a routerLink="/login">{{ translate('Giriş yap') }}</a>
          } @else {
            <p>{{ translate('Bu değerlendirme için gerçek bir kullanıcı hesabıyla giriş yapmalısın.') }}</p>
          }
        </section>
      } @else if (loading) {
        <section class="panel" role="status">{{ translate('Sorular yükleniyor…') }}</section>
      } @else if (error) {
        <section class="panel">
          <p class="error" role="alert">{{ error }}</p>
          <button type="button" class="start-button" (click)="load()">{{ translate('Yeniden dene') }}</button>
        </section>
      } @else if (result; as completed) {
        <section class="panel" aria-labelledby="result-title">
          <span class="eyebrow">{{ translate('TAMAMLANDI') }}</span>
          <h2 id="result-title">{{ translate('Yanıtlarının özeti') }}</h2>
          <p class="muted">{{ translate('Tamamlanma:') }} {{ completed.completedAtUtc | date:(language.language() === 'en' ? 'medium' : 'dd.MM.yyyy HH:mm') }} · {{ completed.answeredQuestionCount }} {{ translate('soru') }}</p>
          <div class="result-grid">
            @for (score of completed.scores; track score.trait) {
              <article class="result-card">
                <div class="score-head"><strong>{{ translate(score.trait) }}</strong><strong>{{ score.score }}/100</strong></div>
                <p class="description">{{ translate(score.description) }}</p>
                <div class="score-track" role="img" [attr.aria-label]="translate(score.trait) + ': ' + score.score + ' / 100'">
                  <div class="score-fill" [style.width.%]="score.score"></div>
                </div>
                <p class="description">{{ translate(score.summary) }}</p>
              </article>
            }
          </div>
          <p class="notice">{{ translate(completed.disclaimer) }}</p>
          <button type="button" class="start-button" (click)="startAgain()">{{ translate('Testi yeniden çöz') }}</button>
        </section>
      } @else if (definition) {
        <section class="panel" aria-labelledby="questionnaire-title">
          <div class="toolbar">
            <div>
              <h2 id="questionnaire-title">{{ translate('Kendine en yakın yanıtı seç') }}</h2>
              <p class="progress-copy">{{ translate('Sayfa') }} {{ page + 1 }} / {{ pageCount }} · {{ answeredCount }} / {{ definition.questionCount }} {{ translate('yanıt') }}</p>
            </div>
            <span class="progress-copy">{{ progressPercent }}% {{ translate('tamamlandı') }}</span>
          </div>
          <div class="progress-track" role="progressbar" [attr.aria-valuenow]="progressPercent" aria-valuemin="0" aria-valuemax="100" [attr.aria-label]="translate('Test ilerlemesi')">
            <div class="progress-fill" [style.width.%]="progressPercent"></div>
          </div>
          <nav class="pagination-wrap" [attr.aria-label]="translate('Test sayfaları')">
            <span class="pagination-label">{{ translate('Sayfa seç · Dolu sayfalar renkli noktayla işaretlenir') }}</span>
            <div class="pagination">
              @for (pageNumber of pageNumbers; track pageNumber) {
                <button type="button" class="page-button" [class.current]="page === pageNumber"
                  [class.completed]="isPageComplete(pageNumber)" [attr.aria-current]="page === pageNumber ? 'page' : null"
                  [attr.aria-label]="translate('Sayfa') + ' ' + (pageNumber + 1) + (isPageComplete(pageNumber) ? ', ' + translate('tamamlandı') : '')"
                  (click)="goToPage(pageNumber)">{{ pageNumber + 1 }}</button>
              }
            </div>
          </nav>
          <p class="muted">{{ translate('Doğru ya da yanlış yanıt yok. Kendini genel olarak düşündüğünde sana en uygun seçeneği işaretle.') }}</p>
          @if (historyError) { <p class="error" role="status">{{ historyError }}</p> }

          <div class="question-list">
            @for (question of visibleQuestions; track question.id; let index = $index) {
              <article class="question">
                <h3><span class="question-number">{{ page * pageSize + index + 1 }}</span>{{ questionText(question) }}</h3>
                <div class="choices" role="group" [attr.aria-label]="translate('Soru') + ' ' + question.id + ' ' + translate('yanıt seçenekleri')">
                  @for (option of definition.responseOptions; track option.value) {
                    <button type="button" class="choice" [class.selected]="answers[question.id] === option.value"
                      [attr.aria-pressed]="answers[question.id] === option.value"
                      (click)="choose(question.id, option.value)">
                      {{ translate(option.label) }}
                    </button>
                  }
                </div>
              </article>
            }
          </div>
          @if (pageError) { <p class="error" role="alert">{{ pageError }}</p> }
          @if (submitError) { <p class="error" role="alert">{{ submitError }}</p> }
          <div class="actions">
            <button type="button" (click)="previousPage()" [disabled]="page === 0 || submitting">{{ translate('Önceki') }}</button>
            @if (page < pageCount - 1) {
              <button type="button" class="primary" (click)="nextPage()" [disabled]="submitting">{{ translate('Devam et') }}</button>
            } @else {
              <button type="button" class="primary" (click)="submit()" [disabled]="submitting">
                {{ translate(submitting ? 'Sonuç hazırlanıyor…' : 'Yanıtlarımı tamamla') }}
              </button>
            }
          </div>
        </section>
      }
    </main>
  `
})
export class PersonalityAssessmentComponent implements OnInit {
  readonly pageSize = 10;
  definition: PersonalityAssessmentDefinition | null = null;
  result: PersonalityAssessmentResult | null = null;
  answers: Record<number, number> = {};
  page = 0;
  loading = false;
  submitting = false;
  error = '';
  historyError = '';
  pageError = '';
  submitError = '';

  constructor(
    public readonly auth: AuthService,
    private readonly api: PersonalityAssessmentService,
    private readonly changeDetector: ChangeDetectorRef,
    public readonly language: LanguageService
  ) {}

  translate(value: string): string { return this.language.translate(value); }

  questionText(question: PersonalityQuestion): string {
    return this.language.language() === 'en'
      ? this.translate(`personality.question.${question.id}`)
      : question.text;
  }

  get pageCount(): number { return Math.ceil((this.definition?.questionCount ?? 0) / this.pageSize); }
  get visibleQuestions(): PersonalityQuestion[] {
    return this.definition?.questions.slice(this.page * this.pageSize, (this.page + 1) * this.pageSize) ?? [];
  }
  get pageNumbers(): number[] { return Array.from({ length: this.pageCount }, (_, index) => index); }
  get answeredCount(): number { return Object.keys(this.answers).length; }
  get progressPercent(): number {
    const total = this.definition?.questionCount ?? 0;
    return total ? Math.round((this.answeredCount / total) * 100) : 0;
  }

  ngOnInit(): void {
    if (this.auth.session() && !this.auth.isDemo()) this.load();
  }

  load(): void {
    if (!this.auth.session() || this.auth.isDemo() || this.loading) return;
    this.loading = true;
    this.error = '';
    this.historyError = '';
    this.api.questions().subscribe({
      next: definition => {
        this.definition = definition;
        this.loading = false;
        this.api.latest().subscribe({
          next: latest => { this.result = latest; this.changed(); },
          error: () => { this.historyError = this.translate('Önceki sonuç görüntülenemedi; yeni bir değerlendirme başlatabilirsin.'); this.changed(); }
        });
        this.changed();
      },
      error: () => {
        this.error = this.translate('Sorular yüklenemedi. Bağlantını kontrol edip yeniden dene.');
        this.loading = false;
        this.changed();
      }
    });
  }

  choose(questionId: number, value: number): void {
    this.answers = { ...this.answers, [questionId]: value };
    this.pageError = '';
    this.submitError = '';
  }

  nextPage(): void {
    if (this.visibleQuestions.some(question => this.answers[question.id] === undefined)) {
      this.pageError = this.translate('Devam etmeden önce bu sayfadaki tüm soruları yanıtla.');
      return;
    }
    this.page = Math.min(this.page + 1, this.pageCount - 1);
    this.pageError = '';
  }

  goToPage(pageNumber: number): void {
    if (pageNumber < 0 || pageNumber >= this.pageCount) return;
    this.page = pageNumber;
    this.pageError = '';
  }

  isPageComplete(pageNumber: number): boolean {
    const questions = this.definition?.questions.slice(pageNumber * this.pageSize, (pageNumber + 1) * this.pageSize) ?? [];
    return questions.length > 0 && questions.every(question => this.answers[question.id] !== undefined);
  }

  previousPage(): void {
    this.page = Math.max(0, this.page - 1);
    this.pageError = '';
  }

  submit(): void {
    if (!this.definition || this.submitting) return;
    if (this.answeredCount !== this.definition.questionCount) {
      const missing = this.definition.questions.find(question => this.answers[question.id] === undefined);
      if (missing) this.page = Math.floor((missing.id - 1) / this.pageSize);
      this.submitError = this.translate('Sonucu görmek için tüm soruları yanıtla.');
      return;
    }

    this.submitting = true;
    this.submitError = '';
    const answers = this.definition.questions.map(question => ({
      questionId: question.id,
      value: this.answers[question.id]
    }));
    this.api.submit(answers).subscribe({
      next: result => { this.result = result; this.submitting = false; this.changed(); },
      error: () => { this.submitError = this.translate('Yanıtların kaydedilemedi. Bağlantını kontrol edip yeniden dene.'); this.submitting = false; this.changed(); }
    });
  }

  startAgain(): void {
    this.answers = {};
    this.result = null;
    this.page = 0;
    this.pageError = '';
    this.submitError = '';
  }

  private changed(): void { this.changeDetector.markForCheck(); }
}

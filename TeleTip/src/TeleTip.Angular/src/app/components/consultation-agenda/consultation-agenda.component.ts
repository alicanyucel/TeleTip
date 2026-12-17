import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { map, Observable } from 'rxjs';
import { Consultation } from '../../models/telecare.model';
import { ConsultationAgendaSummary, ConsultationWorkflowService } from '../../services/consultation-workflow.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

type AgendaFilter = 'upcoming' | 'today' | 'unconfirmed' | 'history' | 'calendar';
type AgendaResult = { items: Consultation[]; page: number; pageSize: number; totalCount: number };

@Component({
  selector: 'app-consultation-agenda',
  imports: [TranslatePipe, DatePipe, RouterLink, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <section>
      <h2>{{ 'Görüşme ajandası' | t }}</h2>
      <p>{{ 'Bugün filtresi sunucuda UTC gününe göre hesaplanır. Yaklaşan ve onaysız listeleri en fazla 50 kayıt gösterir.' | t }}</p>
      <div class="toolbar">
        <button type="button" [disabled]="loading" (click)="load('upcoming')">{{ 'Yaklaşan' | t }}</button>
        <button type="button" [disabled]="loading" (click)="load('today')">{{ 'Bugün (UTC)' | t }}</button>
        <button type="button" [disabled]="loading" (click)="load('unconfirmed')">{{ 'Onayı eksik' | t }}</button>
        <button type="button" [disabled]="loading" (click)="load('history')">{{ 'Geçmiş' | t }}</button>
        <button type="button" [disabled]="summaryLoading" (click)="loadSummary()">{{ 'Durum özeti' | t }}</button>
      </div>
      <form class="form-card" #rangeForm="ngForm" (ngSubmit)="rangeForm.valid && loadCalendar()">
        <h3>{{ 'Tarih aralığı' | t }}</h3>
        <label>{{ 'Başlangıç' | t }}<input type="datetime-local" name="from" [(ngModel)]="from" required></label>
        <label>{{ 'Bitiş' | t }}<input type="datetime-local" name="to" [(ngModel)]="to" required></label>
        <button type="submit" [disabled]="loading || rangeForm.invalid">{{ 'Takvimi getir' | t }}</button>
      </form>
      @if (rangeError) { <p role="alert">{{ 'Bitiş başlangıçtan sonra olmalı ve aralık 90 günü aşmamalıdır.' | t }}</p> }
      @if (summaryLoading) { <p>{{ 'Özet yükleniyor…' | t }}</p> }
      @if (summaryFailed) { <p role="alert">{{ 'Ajanda özeti yüklenemedi.' | t }}</p> }
      @if (summary; as data) {
        @for (count of data.statusCounts; track count.status) {
          <p>{{ statusLabel(count.status) }}: {{ count.count }}</p>
        }
        <p>{{ 'Sonraki planlı görüşme:' | t }} {{ data.nextScheduledAtUtc ? (data.nextScheduledAtUtc | date:'dd.MM.yyyy HH:mm') : ('Yok' | t) }}</p>
      }
      @if (loading) { <p>{{ 'Ajanda yükleniyor…' | t }}</p> }
      @if (failed) { <p role="alert">{{ 'Ajanda yüklenemedi. Yeniden deneyin.' | t }}</p> }
      @if (loaded && items.length === 0) { <p>{{ 'Bu filtrede görüşme bulunamadı.' | t }}</p> }
      @if (loaded) {
        <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="filter !== 'history'" [pageOnly]="filter === 'history'"
          [count]="(items | search:query:['id', 'scheduledAt']).length" />
      }
      @for (item of (items | search:query:['id', 'scheduledAt'] | paginate:searchPage:filter !== 'history'); track item.id) {
        <article class="card list-item">
          <span>{{ item.scheduledAt | date:'dd.MM.yyyy HH:mm' }} · {{ statusLabel(item.status) }}</span>
          <a [routerLink]="['/consultations', item.id]">{{ 'Görüşme ayrıntıları' | t }}</a>
        </article>
      }
      @if (loaded && filter === 'history') {
        <div class="toolbar">
          <button type="button" [disabled]="loading || page <= 1" (click)="load('history', page - 1)">{{ 'Önceki' | t }}</button>
          <span>{{ 'Sayfa' | t }} {{ page }} · {{ totalCount }} {{ 'kayıt' | t }}</span>
          <button type="button" [disabled]="loading || page * pageSize >= totalCount" (click)="load('history', page + 1)">{{ 'Sonraki' | t }}</button>
        </div>
      }
    </section>
  `
})
export class ConsultationAgendaComponent {
  private readonly language = inject(LanguageService);
  items: Consultation[] = [];
  query = '';
  searchPage = 1;
  filter: AgendaFilter = 'upcoming';
  page = 1;
  pageSize = 25;
  totalCount = 0;
  loading = false;
  failed = false;
  loaded = false;
  summary: ConsultationAgendaSummary | null = null;
  summaryLoading = false;
  summaryFailed = false;
  from = '';
  to = '';
  rangeError = false;

  constructor(private readonly api: ConsultationWorkflowService, private readonly changeDetector: ChangeDetectorRef) {}

  statusLabel(status: number): string {
    return [this.language.translate('Planlandı'), this.language.translate('Devam ediyor'), this.language.translate('Tamamlandı'), this.language.translate('İptal edildi')][status] ?? `${this.language.translate('Bilinmeyen durum:')} ${status}`;
  }
  load(filter: Exclude<AgendaFilter, 'calendar'>, page = 1): void {
    if (this.loading) return;
    this.filter = filter; this.loading = true; this.failed = false; this.loaded = false; this.items = [];
    let request: Observable<AgendaResult>;
    if (filter === 'history') {
      request = this.api.history(page);
    } else {
      const source = filter === 'upcoming' ? this.api.upcoming() : filter === 'today' ? this.api.today() : this.api.unconfirmed();
      request = source.pipe(map(items => ({ items, page: 1, pageSize: items.length, totalCount: items.length })));
    }
    this.receive(request);
  }
  loadCalendar(): void {
    if (this.loading) return;
    const from = new Date(this.from);
    const to = new Date(this.to);
    const duration = to.getTime() - from.getTime();
    if (!Number.isFinite(duration) || duration <= 0 || duration > 90 * 24 * 60 * 60 * 1000) {
      this.rangeError = true;
      return;
    }
    this.rangeError = false;
    this.filter = 'calendar'; this.loading = true; this.failed = false; this.loaded = false; this.items = [];
    this.receive(this.api.calendar(from.toISOString(), to.toISOString()).pipe(
      map(items => ({ items, page: 1, pageSize: items.length, totalCount: items.length }))
    ));
  }
  private receive(request: Observable<AgendaResult>): void {
    request.subscribe({
      next: result => {
        this.items = result.items; this.page = result.page; this.pageSize = result.pageSize;
        this.totalCount = result.totalCount; this.loaded = true; this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
    });
  }
  loadSummary(): void {
    if (this.summaryLoading) return;
    this.summary = null; this.summaryLoading = true; this.summaryFailed = false;
    this.api.summary().subscribe({
      next: value => { this.summary = value; this.summaryLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.summaryLoading = false; this.summaryFailed = true; this.changeDetector.markForCheck(); }
    });
  }
}

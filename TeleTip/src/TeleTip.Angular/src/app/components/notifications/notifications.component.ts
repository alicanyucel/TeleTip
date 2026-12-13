import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { NotificationItem, NotificationPreferences } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { NotificationDailyCount, NotificationInboxService, NotificationReadStatus, NotificationTypeSummary } from '../../services/notification-inbox.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';
import { forkJoin } from 'rxjs';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a href="/dashboard">← Genel bakış</a>
    <h1>Bildirimler</h1>
    <app-search-box [(query)]="query" [pageOnly]="true" [count]="(items | search:query:['title', 'message']).length" />
    <div class="toolbar">
      <button type="button" (click)="select(false)" [attr.aria-pressed]="!read">Okunmamış</button>
      <button type="button" (click)="select(true)" [attr.aria-pressed]="read">Okunmuş</button>
      <button *ngIf="!read" type="button" (click)="markAll()" [disabled]="busy">Tümünü okundu işaretle</button>
    </div>
    <p *ngIf="loading">Bildirimler yükleniyor…</p>
    <p *ngIf="failed" role="alert">Bildirimler yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p>
    <p *ngIf="!loading && !failed && items.length === 0">Bildirim bulunamadı.</p>
    <ng-container *ngFor="let item of (items | search:query:['title', 'message']); trackBy: trackById">
      <article class="card list-item">
        <strong>{{ item.title }}</strong>
        <span>{{ item.message }}</span>
        <time>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</time>
        <button type="button" (click)="mark(item)" [disabled]="busy">{{ item.isRead ? 'Okunmadı işaretle' : 'Okundu işaretle' }}</button>
        <button type="button" (click)="loadStatus(item.id)" [disabled]="busy">Okunma durumu</button>
        <button *ngIf="auth.session()?.role === 'Doctor' && item.doctorId === auth.session()?.userId" type="button" (click)="edit(item)" [disabled]="busy">Düzenle</button>
        <button type="button" (click)="remove(item)" [disabled]="busy">Sil</button>
      </article>
    </ng-container>
    <div class="toolbar">
      <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
      <span>Sayfa {{ page }} · {{ total }} kayıt</span>
      <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
    </div>
    <p *ngIf="status">Bildirim {{ status.id }}: {{ status.isRead ? 'Okundu' : 'Okunmadı' }} <span *ngIf="status.readAtUtc">· {{ status.readAtUtc | date:'dd.MM.yyyy HH:mm' }}</span></p>
    <section class="card">
      <h2>Bildirim filtreleri ve özet</h2>
      <button type="button" (click)="loadOverview()" [disabled]="advancedLoading || busy">Özeti getir</button>
      <p *ngIf="unreadCount !== null">Okunmamış: {{ unreadCount }}</p>
      <app-search-box label="Özette ara" [(query)]="summaryQuery" [(page)]="summaryPage" [paginate]="true" [count]="(summaries | search:summaryQuery:['type', 'count']).length" />
      <p *ngFor="let row of (summaries | search:summaryQuery:['type', 'count'] | paginate:summaryPage)">
        {{ typeLabel(row.type) }} · {{ row.isRead ? 'Okunmuş' : 'Okunmamış' }}: {{ row.count }}
      </p>
      <label>Bildirim türü<select [(ngModel)]="advancedType" (ngModelChange)="clearAdvanced()" [disabled]="advancedLoading || busy">
        <option [ngValue]="null">Tür seçin</option>
        <option *ngFor="let type of types" [ngValue]="type">{{ typeLabel(type) }}</option>
      </select></label>
      <button type="button" (click)="loadByType(1)" [disabled]="advancedType === null || advancedLoading || busy">Türe göre getir</button>
      <button type="button" (click)="markTypeRead()" [disabled]="advancedType === null || advancedLoading || busy || advancedUncertain">Bu türü okundu işaretle</button>
      <label>Başlangıç<input type="datetime-local" [(ngModel)]="from" (ngModelChange)="clearAdvanced()" [disabled]="advancedLoading || busy"></label>
      <label>Bitiş<input type="datetime-local" [(ngModel)]="to" (ngModelChange)="clearAdvanced()" [disabled]="advancedLoading || busy"></label>
      <button type="button" (click)="loadRange(1)" [disabled]="advancedLoading || busy">Tarih aralığını getir</button>
      <button type="button" (click)="loadDaily()" [disabled]="advancedLoading || busy">Günlük özeti getir</button>
      <button type="button" (click)="loadRecent()" [disabled]="advancedLoading || busy">Son 20 bildirimi getir</button>
      <label>Görüşme numarası<input [(ngModel)]="consultationId" (ngModelChange)="clearAdvanced()" [disabled]="advancedLoading || busy"></label>
      <button type="button" (click)="loadConsultation()" [disabled]="advancedLoading || busy || !consultationId.trim()">Görüşme bildirimlerini getir</button>
      <button type="button" (click)="markConsultationRead()" [disabled]="advancedLoading || busy || advancedUncertain || !consultationId.trim()">Görüşme bildirimlerini okundu işaretle</button>
      <p *ngIf="advancedError" role="alert">{{ advancedError }}</p>
      <button *ngIf="advancedUncertain" type="button" (click)="load()" [disabled]="loading || busy">Bildirimleri yenile</button>
      <app-search-box label="Sonuçlarda ara" [(query)]="advancedQuery" [(page)]="advancedClientPage" [paginate]="true"
        [pageOnly]="advancedMode === 'type' || advancedMode === 'range'" [count]="(advancedItems | search:advancedQuery:['title', 'message']).length" />
      <article class="card" *ngFor="let item of (advancedItems | search:advancedQuery:['title', 'message'] | paginate:advancedClientPage)">
        <strong>{{ item.title }}</strong><p>{{ item.message }}</p>
        <span>{{ item.createdAt | date:'dd.MM.yyyy HH:mm' }} · {{ item.isRead ? 'Okundu' : 'Okunmadı' }}</span>
        <button type="button" (click)="loadStatus(item.id)" [disabled]="busy">Okunma durumu</button>
      </article>
      <div class="toolbar" *ngIf="advancedMode === 'type' || advancedMode === 'range'">
        <button type="button" (click)="advancedMode === 'type' ? loadByType(advancedPage - 1) : loadRange(advancedPage - 1)" [disabled]="advancedLoading || advancedPage <= 1">Önceki sunucu sayfası</button>
        <span>Sayfa {{ advancedPage }} · {{ advancedTotal }} kayıt</span>
        <button type="button" (click)="advancedMode === 'type' ? loadByType(advancedPage + 1) : loadRange(advancedPage + 1)" [disabled]="advancedLoading || advancedPage * advancedPageSize >= advancedTotal">Sonraki sunucu sayfası</button>
      </div>
      <app-search-box label="Günlük özette ara" [(query)]="dailyQuery" [(page)]="dailyPage" [paginate]="true" [count]="(daily | search:dailyQuery:['dateUtc', 'count']).length" />
      <p *ngFor="let row of (daily | search:dailyQuery:['dateUtc', 'count'] | paginate:dailyPage)">{{ row.dateUtc | date:'dd.MM.yyyy':'UTC' }} (UTC) · {{ row.isRead ? 'Okunmuş' : 'Okunmamış' }}: {{ row.count }}</p>
    </section>
    <section *ngIf="auth.session()?.role === 'Patient' && preferences" class="card preferences">
      <h2>Bildirim tercihleri</h2>
      <label class="checkbox"><input type="checkbox" [(ngModel)]="preferences!.emailEnabled"> E-posta bildirimleri</label>
      <label class="checkbox"><input type="checkbox" [(ngModel)]="preferences!.smsEnabled"> SMS bildirimleri</label>
      <button type="button" (click)="savePreferences()" [disabled]="busy">Tercihleri kaydet</button>
    </section>
  `
})
export class NotificationsComponent implements OnInit {
  items: NotificationItem[] = [];
  query = '';
  preferences: NotificationPreferences | null = null;
  read = false;
  page = 1;
  pageSize = 50;
  total = 0;
  loading = false;
  failed = false;
  busy = false;
  types: number[] = [];
  summaries: NotificationTypeSummary[] = [];
  unreadCount: number | null = null;
  advancedType: number | null = null;
  from = ''; to = ''; consultationId = '';
  advancedItems: NotificationItem[] = []; daily: NotificationDailyCount[] = [];
  advancedMode: 'type' | 'range' | 'recent' | 'consultation' | '' = '';
  advancedPage = 1; advancedPageSize = 50; advancedTotal = 0; advancedClientPage = 1;
  advancedQuery = ''; summaryQuery = ''; summaryPage = 1; dailyQuery = ''; dailyPage = 1;
  advancedLoading = false; advancedError = ''; advancedUncertain = false;
  status: NotificationReadStatus | null = null;

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly mutations: TelecareMutationsService,
    private readonly inbox: NotificationInboxService,
  ) {}

  typeLabel(type: number): string {
    return ['AI uyarısı', 'Görüşme hatırlatması', 'Reçete', 'Rapor', 'Bekleme listesi', 'Bakım toplantısı', 'Genel', 'Görüntüleme'][type] ?? `Tür ${type}`;
  }
  clearAdvanced(): void { this.advancedItems = []; this.advancedMode = ''; this.daily = []; this.status = null; }
  loadOverview(): void {
    if (this.advancedLoading || this.busy) return;
    this.advancedLoading = true; this.advancedError = '';
    forkJoin({ count: this.inbox.unreadCount(), summary: this.inbox.summary(), types: this.inbox.types() }).subscribe({
      next: result => { this.unreadCount = result.count.count; this.summaries = result.summary; this.types = result.types; this.advancedLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.advancedLoading = false; this.advancedError = 'Özet yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  private dates(maxDays: number): { from: string; to: string } | null {
    const from = new Date(this.from); const to = new Date(this.to);
    if (!this.from || !this.to || !Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) ||
        to.getTime() <= from.getTime() || to.getTime() - from.getTime() > maxDays * 86400000) {
      this.advancedError = `Geçerli ve en fazla ${maxDays} günlük bir tarih aralığı girin.`; return null;
    }
    return { from: from.toISOString(), to: to.toISOString() };
  }
  loadByType(page: number): void {
    if (this.advancedType === null || this.advancedLoading || this.busy || page < 1) return;
    this.advancedLoading = true; this.advancedError = '';
    this.inbox.byType(this.advancedType, page).subscribe({
      next: value => { this.advancedItems = value.items; this.advancedPage = value.page; this.advancedPageSize = value.pageSize; this.advancedTotal = value.totalCount; this.advancedMode = 'type'; this.advancedClientPage = 1; this.advancedLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.advancedItems = []; this.advancedLoading = false; this.advancedError = 'Bildirimler yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  loadRange(page: number): void {
    if (this.advancedLoading || this.busy || page < 1) return;
    const dates = this.dates(180); if (!dates) return;
    this.advancedLoading = true; this.advancedError = '';
    this.inbox.range(dates.from, dates.to, page).subscribe({
      next: value => { this.advancedItems = value.items; this.advancedPage = value.page; this.advancedPageSize = value.pageSize; this.advancedTotal = value.totalCount; this.advancedMode = 'range'; this.advancedClientPage = 1; this.advancedLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.advancedItems = []; this.advancedLoading = false; this.advancedError = 'Bildirimler yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  loadRecent(): void { this.loadItems('recent'); }
  loadConsultation(): void { this.loadItems('consultation'); }
  private loadItems(mode: 'recent' | 'consultation'): void {
    if (this.advancedLoading || this.busy || (mode === 'consultation' && !this.consultationId.trim())) return;
    this.advancedLoading = true; this.advancedError = '';
    const request = mode === 'recent' ? this.inbox.recent() : this.inbox.consultation(this.consultationId.trim());
    request.subscribe({
      next: items => { this.advancedItems = items; this.advancedMode = mode; this.advancedClientPage = 1; this.advancedLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.advancedItems = []; this.advancedLoading = false; this.advancedError = 'Bildirimler yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  loadDaily(): void {
    if (this.advancedLoading || this.busy) return;
    const dates = this.dates(90); if (!dates) return;
    this.advancedLoading = true; this.advancedError = '';
    this.inbox.dailySummary(dates.from, dates.to).subscribe({
      next: items => { this.daily = items; this.dailyPage = 1; this.advancedLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.daily = []; this.advancedLoading = false; this.advancedError = 'Günlük özet yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  loadStatus(id: string): void {
    if (this.busy) return;
    this.busy = true; this.status = null;
    this.inbox.status(id).subscribe({
      next: result => { this.status = result; this.busy = false; this.changeDetector.markForCheck(); },
      error: () => { this.busy = false; this.advancedError = 'Okunma durumu yüklenemedi.'; this.changeDetector.markForCheck(); }
    });
  }
  markTypeRead(): void {
    if (this.advancedType === null || this.busy || this.advancedLoading || this.advancedUncertain) return;
    this.markFiltered(this.inbox.markTypeRead(this.advancedType));
  }
  markConsultationRead(): void {
    if (!this.consultationId.trim() || this.busy || this.advancedLoading || this.advancedUncertain) return;
    this.markFiltered(this.inbox.markConsultationRead(this.consultationId.trim()));
  }
  private markFiltered(request: import('rxjs').Observable<{ updatedCount: number }>): void {
    this.busy = true;
    request.subscribe({
      next: result => {
        this.busy = false; this.advancedItems = []; this.advancedMode = ''; this.unreadCount = null; this.summaries = [];
        this.toastr.success(`${result.updatedCount} bildirim okundu işaretlendi.`); this.load();
      },
      error: () => { this.busy = false; this.advancedUncertain = true; this.advancedError = 'İşlem tamamlanamadı veya sonucu alınamadı; tekrar denemeden önce bildirimleri yenileyin.'; this.changeDetector.markForCheck(); }
    });
  }

  ngOnInit(): void {
    this.load();
    if (this.auth.session()?.role === 'Patient') {
      this.api.notificationPreferences().subscribe({
        next: value => { this.preferences = value; this.changeDetector.markForCheck(); },
        error: () => { this.changeDetector.markForCheck(); }
      });
    }
  }

  select(read: boolean): void { this.read = read; this.page = 1; this.load(); }

  trackById(_index: number, item: NotificationItem): string { return item.id; }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.status = null; this.advancedItems = []; this.advancedMode = ''; this.summaries = []; this.unreadCount = null;
    this.api.notifications(this.read, this.page).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.advancedUncertain = false; this.changeDetector.markForCheck();
      },
      error: () => { this.items = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  mark(item: NotificationItem): void {
    this.busy = true;
    this.api.markNotification(item.id, !item.isRead).subscribe({
      next: () => { this.busy = false; this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  markAll(): void {
    this.busy = true;
    this.api.markAllNotificationsRead().subscribe({
      next: () => { this.busy = false; this.page = 1; this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async edit(item: NotificationItem): Promise<void> {
    const title = await Swal.fire({ title: 'Bildirim başlığı', input: 'text', inputValue: item.title,
      showCancelButton: true, confirmButtonText: 'Devam', cancelButtonText: 'Vazgeç' });
    if (!title.isConfirmed) return;
    const message = await Swal.fire({ title: 'Bildirim mesajı', input: 'textarea', inputValue: item.message,
      showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç' });
    if (!message.isConfirmed || this.busy) return;
    const nextTitle = typeof title.value === 'string' ? title.value.trim() : '';
    const nextMessage = typeof message.value === 'string' ? message.value.trim() : '';
    if (!nextTitle || !nextMessage) { this.toastr.error('Başlık ve mesaj boş olamaz.'); return; }
    this.busy = true;
    this.mutations.update('notifications', item.id, { type: item.type, title: nextTitle, message: nextMessage }).subscribe({
      next: () => { this.busy = false; this.toastr.success('Bildirim güncellendi.'); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  async remove(item: NotificationItem): Promise<void> {
    const result = await Swal.fire({ title: 'Bildirim silinsin mi?', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.mutations.delete('notifications', item.id).subscribe({
      next: () => {
        this.busy = false;
        if (this.page > 1 && this.items.length === 1) this.page--;
        this.toastr.success('Bildirim silindi.'); this.load();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }

  savePreferences(): void {
    if (!this.preferences) return;
    this.busy = true;
    this.api.updateNotificationPreferences(this.preferences).subscribe({
      next: value => {
        this.preferences = value; this.busy = false;
        this.toastr.success('Bildirim tercihleri kaydedildi.'); this.changeDetector.markForCheck();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

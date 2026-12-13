import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { NotificationItem, NotificationPreferences } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchPipe, SearchBoxComponent],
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
        <button *ngIf="auth.session()?.role === 'Doctor' && item.doctorId === auth.session()?.userId" type="button" (click)="edit(item)" [disabled]="busy">Düzenle</button>
        <button type="button" (click)="remove(item)" [disabled]="busy">Sil</button>
      </article>
    </ng-container>
    <div class="toolbar">
      <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
      <span>Sayfa {{ page }} · {{ total }} kayıt</span>
      <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
    </div>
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

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly mutations: TelecareMutationsService,
  ) {}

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
    this.api.notifications(this.read, this.page).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.changeDetector.markForCheck();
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

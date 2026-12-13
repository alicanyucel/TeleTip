import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { CareActionItem } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-care-tasks',
  standalone: true,
  imports: [DatePipe, RouterLink, SearchPipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Takip görevleri</h1>
    <p>Bakım toplantılarından oluşturulan takip görevleri.</p>
    <app-search-box [(query)]="query" [pageOnly]="true" [count]="(items | search:query:['description']).length" />
    @if (loading) { <p>Görevler yükleniyor…</p> }
    @if (failed) { <p role="alert">Görevler yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (!loading && !failed && items.length === 0) { <p>Görev bulunamadı.</p> }
    @for (item of (items | search:query:['description']); track item.id) {
      <article class="card list-item">
        <strong>{{ item.description }}</strong>
        <span>{{ statuses[item.status] ?? item.status }}</span>
        @if (item.dueAt) { <time>Son tarih: {{ item.dueAt | date:'dd.MM.yyyy HH:mm' }}</time> }
        @if (auth.session(); as user) {
          @if (user.role === 'Doctor' && item.status < 2) {
            <div class="toolbar">
              @if (item.status === 0) {
                <button type="button" (click)="act(item, 'start')" [disabled]="busy">Çalışmaya al</button>
              }
              <button type="button" (click)="act(item, 'complete')" [disabled]="busy">Tamamla</button>
              @if (item.createdByDoctorId === user.userId) {
                <button type="button" (click)="act(item, 'cancel')" [disabled]="busy">İptal et</button>
              }
            </div>
          }
        }
      </article>
    }
    <div class="toolbar">
      <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
      <span>Sayfa {{ page }} · {{ total }} görev</span>
      <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
    </div>
  `
})
export class CareTasksComponent implements OnInit {
  readonly statuses = ['Açık', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'];
  items: CareActionItem[] = [];
  query = '';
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
  ) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true; this.failed = false;
    this.api.careTasks(this.page).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.items = []; this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }

  async act(item: CareActionItem, action: 'start' | 'complete' | 'cancel'): Promise<void> {
    if (this.busy) return;
    if (action !== 'start') {
      const result = await Swal.fire({
        title: action === 'cancel' ? 'Görev iptal edilsin mi?' : 'Görev tamamlansın mı?',
        icon: 'question', showCancelButton: true, confirmButtonText: 'Evet', cancelButtonText: 'Vazgeç'
      });
      if (!result.isConfirmed) return;
    }
    this.busy = true;
    this.api.careTaskAction(item.id, action).subscribe({
      next: () => { this.busy = false; this.toastr.success('Görev güncellendi.'); this.load(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

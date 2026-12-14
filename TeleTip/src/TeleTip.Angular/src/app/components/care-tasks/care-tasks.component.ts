import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { CareActionItem, CareActionItemUpdate, Page } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

type CareTaskView = 'all' | 'mine' | 'overdue' | 'due-soon' | 'due-today' | 'patient' | 'conference';
type CareTaskResult = Page<CareActionItem> | CareActionItem[];

@Component({
  selector: 'app-care-tasks',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Takip görevleri</h1>
    <p>Bakım toplantılarından oluşturulan takip görevleri.</p>

    @if (summaryFailed) {
      <p role="alert">Görev özeti yüklenemedi. <button type="button" (click)="loadSummary()">Tekrar dene</button></p>
    } @else if (summary; as totals) {
      <section class="card" aria-label="Görev özeti">
        <strong>Görev özeti</strong>
        @for (count of totals.statusCounts; track count.status) {
          <span>{{ statuses[count.status] ?? ('Bilinmeyen: ' + count.status) }}: {{ count.count }}</span>
        }
        <span>Geciken açık görev: {{ totals.overdueOpenItems }}</span>
      </section>
    }

    <section class="form-card">
      <label>Görev görünümü
        <select [(ngModel)]="view" (ngModelChange)="page = 1; load()" [disabled]="loading || busy">
          <option value="all">Erişebildiğim tüm görevler</option>
          <option value="mine">Bana atanan / kendi görevlerim</option>
          <option value="overdue">Gecikenler</option>
          <option value="due-soon">Önümüzdeki 7 gün</option>
          <option value="due-today">Bugün son tarihli</option>
          <option value="patient">Hasta görevleri</option>
          <option value="conference">Toplantı görevleri</option>
        </select>
      </label>
      @if (view === 'all' || view === 'mine') {
        <label>Durum
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; load()" [disabled]="loading || busy">
            <option value="">Tümü</option>
            <option value="0">Açık</option>
            <option value="1">Devam ediyor</option>
            <option value="2">Tamamlandı</option>
            <option value="3">İptal edildi</option>
          </select>
        </label>
      }
      @if (view === 'all') {
        <label>Başlangıç tarihi<input type="datetime-local" [(ngModel)]="dueFrom"></label>
        <label>Bitiş tarihi<input type="datetime-local" [(ngModel)]="dueTo"></label>
      }
      @if (view === 'patient') {
        <label>Hasta numarası<input [(ngModel)]="patientId" autocomplete="off"></label>
      }
      @if (view === 'conference') {
        <label>Toplantı numarası<input [(ngModel)]="conferenceId" autocomplete="off"></label>
      }
      <button type="button" (click)="load()" [disabled]="loading || busy">Görevleri getir</button>
      @if (filterError) { <p role="alert">{{ filterError }}</p> }
    </section>

    <app-search-box [(query)]="query" [pageOnly]="true"
      [count]="(items | search:query:['description', 'patientId', 'assignedDoctorId']).length" />
    @if (loading) { <p>Görevler yükleniyor…</p> }
    @if (failed) { <p role="alert">Görevler yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (!loading && !failed && items.length === 0) { <p>Görev bulunamadı.</p> }
    @for (item of (items | search:query:['description', 'patientId', 'assignedDoctorId']); track item.id) {
      <article class="card list-item">
        <strong>{{ item.description }}</strong>
        <span>{{ statuses[item.status] ?? ('Bilinmeyen: ' + item.status) }}</span>
        <span>Hasta: {{ item.patientId }} · Atanan doktor: {{ item.assignedDoctorId }}</span>
        @if (item.dueAt) { <time>Son tarih: {{ item.dueAt | date:'dd.MM.yyyy HH:mm' }}</time> }
        <button type="button" (click)="open(item.id)" [disabled]="loading || detailLoading || busy">Ayrıntılar</button>
        @if ((auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') && item.status < 2) {
          <div class="toolbar">
            @if (item.status === 0) {
              <button type="button" (click)="act(item, 'start')" [disabled]="busy || uncertain">Çalışmaya al</button>
            }
            <button type="button" (click)="act(item, 'complete')" [disabled]="busy || uncertain">Tamamla</button>
            @if (item.createdByDoctorId === auth.session()?.userId) {
              <button type="button" (click)="act(item, 'cancel')" [disabled]="busy || uncertain">İptal et</button>
            }
          </div>
        }
      </article>
    }
    @if (pagedView) {
      <div class="toolbar">
        <button type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">Önceki</button>
        <span>Sayfa {{ page }} · {{ total }} görev</span>
        <button type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">Sonraki</button>
      </div>
    }

    @if (uncertain) {
      <p role="alert">İşlem sonucu doğrulanamadı. Tekrar denemeden önce listeyi yenileyip durumu kontrol edin.</p>
    }
    @if (detailLoading) { <p>Görev ayrıntıları yükleniyor…</p> }
    @if (detailFailed) { <p role="alert">Görev ayrıntıları yüklenemedi. <button type="button" (click)="open(detailId)">Tekrar dene</button></p> }
    @if (detail; as item) {
      <section class="form-card">
        <h2>Görev ayrıntıları</h2>
        <p>{{ item.description }}</p>
        <p>Durum: {{ statuses[item.status] ?? ('Bilinmeyen: ' + item.status) }}</p>
        <p>Hasta: {{ item.patientId }} · Toplantı: {{ item.conferenceId }}</p>
        <p>Oluşturan doktor: {{ item.createdByDoctorId }} · Atanan doktor: {{ item.assignedDoctorId }}</p>
        @if (item.dueAt) { <p>Son tarih: {{ item.dueAt | date:'dd.MM.yyyy HH:mm' }}</p> }
        @if (item.completedAt) { <p>Tamamlanma: {{ item.completedAt | date:'dd.MM.yyyy HH:mm' }}</p> }

        @if (canManage(item) && item.status < 2) {
          <form #editForm="ngForm" (ngSubmit)="editForm.valid && update(item)">
            <h3>Görevi düzenle</h3>
            <label>Açıklama<textarea name="description" [(ngModel)]="editDescription" maxlength="1000" required></textarea></label>
            <label>Son tarih<input type="datetime-local" name="dueAt" [(ngModel)]="editDueAt"></label>
            <button type="submit" [disabled]="busy || uncertain || editForm.invalid">Kaydet</button>
          </form>
          <form #assigneeForm="ngForm" (ngSubmit)="assigneeForm.valid && reassign(item)">
            <h3>Görevi yeniden ata</h3>
            <label>Yeni doktor numarası<input name="assignedDoctorId" [(ngModel)]="newAssigneeId" required></label>
            <button type="submit" [disabled]="busy || uncertain || assigneeForm.invalid">Ata</button>
          </form>
        }
      </section>
    }
  `
})
export class CareTasksComponent implements OnInit {
  readonly statuses = ['Açık', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'];
  items: CareActionItem[] = [];
  summary: { statusCounts: { status: number; count: number }[]; overdueOpenItems: number } | null = null;
  detail: CareActionItem | null = null;
  query = '';
  view: CareTaskView = 'all';
  statusFilter = '';
  patientId = '';
  conferenceId = '';
  dueFrom = '';
  dueTo = '';
  editDescription = '';
  editDueAt = '';
  newAssigneeId = '';
  detailId = '';
  page = 1;
  pageSize = 50;
  total = 0;
  loading = false;
  failed = false;
  summaryFailed = false;
  detailLoading = false;
  detailFailed = false;
  busy = false;
  uncertain = false;
  filterError = '';

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  get pagedView(): boolean {
    return this.view === 'all' || this.view === 'mine' || this.view === 'patient';
  }

  ngOnInit(): void {
    this.load();
    this.loadSummary();
  }

  load(): void {
    if (this.loading || this.busy) return;
    this.filterError = '';
    const status = this.statusFilter === '' ? undefined : Number(this.statusFilter);
    let request: Observable<CareTaskResult>;
    switch (this.view) {
      case 'all': {
        if (!!this.dueFrom !== !!this.dueTo) {
          this.filterError = 'Tarih aralığı için başlangıç ve bitiş birlikte girilmelidir.';
          return;
        }
        const from = this.dueFrom ? new Date(this.dueFrom) : null;
        const to = this.dueTo ? new Date(this.dueTo) : null;
        if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime())) || (from && to && from > to)) {
          this.filterError = 'Geçerli bir tarih aralığı girin.';
          return;
        }
        request = this.api.careTasks(this.page, this.pageSize, {
          status,
          dueFromUtc: from?.toISOString(),
          dueToUtc: to?.toISOString()
        });
        break;
      }
      case 'mine':
        request = this.api.myCareTasks(this.page, this.pageSize, status);
        break;
      case 'overdue':
        request = this.api.overdueCareTasks();
        break;
      case 'due-soon':
        request = this.api.dueSoonCareTasks();
        break;
      case 'due-today':
        request = this.api.dueTodayCareTasks();
        break;
      case 'patient':
        if (!this.patientId.trim()) {
          this.filterError = 'Hasta numarası girin.';
          return;
        }
        request = this.api.careTasksForPatient(this.patientId.trim(), this.page, this.pageSize);
        break;
      case 'conference':
        if (!this.conferenceId.trim()) {
          this.filterError = 'Toplantı numarası girin.';
          return;
        }
        request = this.api.careTasksForConference(this.conferenceId.trim());
        break;
    }

    this.loading = true;
    this.failed = false;
    request.subscribe({
      next: result => {
        if (Array.isArray(result)) {
          this.items = result;
          this.total = result.length;
        } else {
          this.items = result.items;
          this.total = result.totalCount;
          this.page = result.page;
          this.pageSize = result.pageSize;
        }
        this.loading = false;
        this.uncertain = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.items = [];
        this.loading = false;
        this.failed = true;
        this.changeDetector.markForCheck();
      }
    });
  }

  loadSummary(): void {
    this.summaryFailed = false;
    this.api.careTasksSummary().subscribe({
      next: summary => { this.summary = summary; this.changeDetector.markForCheck(); },
      error: () => { this.summary = null; this.summaryFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  open(id: string): void {
    if (!id || this.loading || this.busy || this.detailLoading) return;
    this.detailId = id;
    this.detail = null;
    this.detailLoading = true;
    this.detailFailed = false;
    this.api.careTask(id).subscribe({
      next: item => {
        this.detail = item;
        this.editDescription = item.description;
        this.editDueAt = item.dueAt ? this.localDate(new Date(item.dueAt)) : '';
        this.newAssigneeId = item.assignedDoctorId;
        this.detailLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.detailLoading = false; this.detailFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  canManage(item: CareActionItem): boolean {
    const user = this.auth.session();
    return user?.role === 'Admin' || (user?.role === 'Doctor' && item.createdByDoctorId === user.userId);
  }

  update(item: CareActionItem): void {
    const description = this.editDescription.trim();
    const due = this.editDueAt ? new Date(this.editDueAt) : null;
    if (!description || description.length > 1000 || (due && !Number.isFinite(due.getTime()))) {
      this.toastr.error('Görev açıklamasını ve son tarihini kontrol edin.');
      return;
    }
    const request: CareActionItemUpdate = { description, dueAtUtc: due?.toISOString() ?? null };
    this.mutate(this.api.updateCareTask(item.id, request), 'Görev güncellendi.');
  }

  reassign(item: CareActionItem): void {
    const doctorId = this.newAssigneeId.trim();
    if (!doctorId) {
      this.toastr.error('Atanacak doktor numarası girin.');
      return;
    }
    this.mutate(this.api.reassignCareTask(item.id, doctorId), 'Görev yeniden atandı.');
  }

  async act(item: CareActionItem, action: 'start' | 'complete' | 'cancel'): Promise<void> {
    if (this.busy || this.uncertain) return;
    if (action !== 'start') {
      const result = await Swal.fire({
        title: action === 'cancel' ? 'Görev iptal edilsin mi?' : 'Görev tamamlansın mı?',
        icon: 'question', showCancelButton: true, confirmButtonText: 'Evet', cancelButtonText: 'Vazgeç'
      });
      if (!result.isConfirmed) return;
    }
    this.mutate(this.api.careTaskAction(item.id, action), 'Görev güncellendi.');
  }

  private mutate(request: Observable<CareActionItem>, message: string): void {
    if (this.busy || this.uncertain || this.loading) return;
    this.busy = true;
    request.subscribe({
      next: item => {
        this.detail = item;
        this.busy = false;
        this.toastr.success(message);
        this.load();
        this.loadSummary();
      },
      error: () => {
        this.busy = false;
        this.uncertain = true;
        this.changeDetector.markForCheck();
      }
    });
  }

  private localDate(date: Date): string {
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
}

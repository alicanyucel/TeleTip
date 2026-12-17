import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { CareActionItem, CareActionItemUpdate, Page } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { environment } from '../../environments/environment';
import { SearchPipe } from '../../pipe/search.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

type CareTaskView = 'all' | 'mine' | 'overdue' | 'due-soon' | 'due-today' | 'patient' | 'conference';
type CareTaskResult = Page<CareActionItem> | CareActionItem[];

@Component({
  selector: 'app-care-tasks',
  standalone: true,
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink, SearchPipe, SearchBoxComponent],
  template: `
    <main class="care-tasks-page">
      <header class="page-header">
        <div>
          <a class="back-link" routerLink="/dashboard">{{ '← Genel bakış' | t }}</a>
          <p class="eyebrow">{{ 'KLİNİK İŞ AKIŞI' | t }}</p>
          <h1>{{ 'Takip görevleri' | t }}</h1>
          <p class="page-description">{{ 'Bakım toplantılarından oluşturulan görevleri görüntüleyin ve yönetin.' | t }}</p>
        </div>
        <button class="button-secondary refresh-button" type="button" (click)="load()" [disabled]="loading || busy">{{ 'Yenile' | t }}</button>
      </header>
    @if (auth.isDemo()) {
      <p class="notice">{{ 'Demo modunda gerçek takip görevleri yüklenmez. Görevleri görmek için gerçek hesabınızla' | t }} <a routerLink="/login">{{ 'giriş yapın' | t }}</a>.</p>
    }

    @if (summaryFailed && !auth.isDemo()) {
      <p role="alert">{{ summaryErrorMessage }} <button type="button" (click)="loadSummary()">{{ 'Tekrar dene' | t }}</button></p>
    } @else if (summary; as totals) {
      <section class="summary-panel card" [attr.aria-label]="('Görev özeti' | t)">
        <div class="section-heading">
          <div><p class="eyebrow">{{ 'GENEL DURUM' | t }}</p><h2>{{ 'Görev özeti' | t }}</h2></div>
          <span class="summary-caption">{{ 'Erişebildiğiniz görevlerin dağılımı' | t }}</span>
        </div>
        <div class="summary-grid stats">
        @for (count of totals.statusCounts; track count.status) {
          <article class="summary-stat card">
            <span>{{ statuses[count.status] ?? (('Bilinmeyen:' | t) + ' ' + count.status) }}</span>
            <strong>{{ count.count }}</strong>
          </article>
        }
          <article class="summary-stat overdue-stat card"><span>{{ 'Geciken açık görev' | t }}</span><strong>{{ totals.overdueOpenItems }}</strong></article>
        </div>
      </section>
    }

    <section class="filters-panel form-card" [attr.aria-label]="('Görev filtreleri' | t)">
      <div class="section-heading"><div><p class="eyebrow">{{ 'LİSTEYİ DARALT' | t }}</p><h2>{{ 'Görevleri filtrele' | t }}</h2></div></div>
      <div class="filter-grid stats">
      <label>{{ 'Görev görünümü' | t }}
        <select [(ngModel)]="view" (ngModelChange)="page = 1; load()" [disabled]="loading || busy">
          <option value="all">{{ 'Erişebildiğim tüm görevler' | t }}</option>
          <option value="mine">{{ 'Bana atanan / kendi görevlerim' | t }}</option>
          <option value="overdue">{{ 'Gecikenler' | t }}</option>
          <option value="due-soon">{{ 'Önümüzdeki 7 gün' | t }}</option>
          <option value="due-today">{{ 'Bugün son tarihli' | t }}</option>
          <option value="patient">{{ 'Hasta görevleri' | t }}</option>
          <option value="conference">{{ 'Toplantı görevleri' | t }}</option>
        </select>
      </label>
      @if (view === 'all' || view === 'mine') {
        <label>{{ 'Durum' | t }}
          <select [(ngModel)]="statusFilter" (ngModelChange)="page = 1; load()" [disabled]="loading || busy">
            <option value="">{{ 'Tümü' | t }}</option>
            <option value="0">{{ 'Açık' | t }}</option>
            <option value="1">{{ 'Devam ediyor' | t }}</option>
            <option value="2">{{ 'Tamamlandı' | t }}</option>
            <option value="3">{{ 'İptal edildi' | t }}</option>
          </select>
        </label>
      }
      @if (view === 'all') {
        <label>{{ 'Başlangıç tarihi' | t }}<input type="datetime-local" [(ngModel)]="dueFrom"></label>
        <label>{{ 'Bitiş tarihi' | t }}<input type="datetime-local" [(ngModel)]="dueTo"></label>
      }
      @if (view === 'patient') {
        <label>{{ 'Hasta numarası' | t }}<input [(ngModel)]="patientId" autocomplete="off"></label>
      }
      @if (view === 'conference') {
        <label>{{ 'Toplantı numarası' | t }}<input [(ngModel)]="conferenceId" autocomplete="off"></label>
      }
      </div>
      @if (filterError) { <p role="alert">{{ filterError }}</p> }
      <div class="filter-actions">
        <button class="primary" type="button" (click)="page = 1; load()" [disabled]="loading || busy">
          {{ loading ? ('Görevler yükleniyor…' | t) : ('Görevleri getir' | t) }}
        </button>
      </div>
    </section>

    <section class="search-panel card" [attr.aria-label]="('Görev arama' | t)">
      <div class="section-heading">
        <div><h2>{{ 'Görev listesi' | t }}</h2><p class="muted">{{ 'Arama, yüklenen görevler içinde yapılır.' | t }}</p></div>
        <span class="result-count">{{ total }} {{ 'görev' | t }}</span>
      </div>
      <app-search-box [(query)]="query" [pageOnly]="true"
        [count]="(items | search:query:['description', 'patientId', 'assignedDoctorId']).length" />
    </section>
    @if (loading) { <p class="state-message" role="status">{{ 'Görevler yükleniyor…' | t }}</p> }
    @if (failed && !auth.isDemo()) { <p role="alert">{{ loadErrorMessage }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (!auth.isDemo() && !loading && !failed && items.length === 0) {
      <p class="empty-state">{{ 'Bu filtrelerle eşleşen görev bulunamadı.' | t }}</p>
    }
    <section class="task-list" [attr.aria-label]="('Takip görevleri' | t)">
      @for (item of (items | search:query:['description', 'patientId', 'assignedDoctorId']); track item.id) {
        <article class="card list-item task-card">
          <div class="task-heading">
            <div class="task-title">
              <span class="status-chip"
                [class.status-open]="item.status === 0"
                [class.status-progress]="item.status === 1"
                [class.status-complete]="item.status === 2"
                [class.status-cancelled]="item.status === 3">
                {{ statuses[item.status] ?? (('Bilinmeyen:' | t) + ' ' + item.status) }}
              </span>
              <strong class="task-description">{{ item.description }}</strong>
            </div>
            <div class="task-actions toolbar">
              <button class="button-secondary" type="button" (click)="open(item.id)"
                [disabled]="loading || detailLoading || busy">{{ 'Ayrıntılar' | t }}</button>
              @if ((auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') && item.status < 2) {
                <div class="task-action-group toolbar">
                  @if (item.status === 0) {
                    <button class="button-secondary" type="button" (click)="act(item, 'start')" [disabled]="busy || uncertain">{{ 'Çalışmaya al' | t }}</button>
                  }
                  <button class="primary" type="button" (click)="act(item, 'complete')" [disabled]="busy || uncertain">{{ 'Tamamla' | t }}</button>
                  @if (item.createdByDoctorId === auth.session()?.userId) {
                    <button class="button-danger" type="button" (click)="act(item, 'cancel')" [disabled]="busy || uncertain">{{ 'İptal et' | t }}</button>
                  }
                </div>
              }
            </div>
          </div>
          <div class="task-metadata stats">
            <span class="card">{{ 'Hasta' | t }}<strong>{{ item.patientId }}</strong></span>
            <span class="card">{{ 'Atanan doktor' | t }}<strong>{{ item.assignedDoctorId }}</strong></span>
            @if (item.dueAt) { <span class="card">{{ 'Son tarih' | t }}<strong><time>{{ item.dueAt | date:'dd.MM.yyyy HH:mm' }}</time></strong></span> }
          </div>
        </article>
      }
    </section>
    @if (pagedView) {
      <nav class="pagination toolbar" [attr.aria-label]="('Görev listesi sayfaları' | t)">
        <button class="button-secondary" type="button" (click)="page = page - 1; load()" [disabled]="loading || page <= 1">{{ 'Önceki' | t }}</button>
        <span>{{ 'Sayfa' | t }} {{ page }} · {{ total }} {{ 'görev' | t }}</span>
        <button class="button-secondary" type="button" (click)="page = page + 1; load()" [disabled]="loading || page * pageSize >= total">{{ 'Sonraki' | t }}</button>
      </nav>
    }

    @if (uncertain) {
      <p role="alert">{{ 'İşlem sonucu doğrulanamadı. Tekrar denemeden önce listeyi yenileyip durumu kontrol edin.' | t }}</p>
    }
    @if (detailLoading) { <p class="state-message" role="status">{{ 'Görev ayrıntıları yükleniyor…' | t }}</p> }
    @if (detailFailed) { <p role="alert">{{ 'Görev ayrıntıları yüklenemedi.' | t }} <button type="button" (click)="open(detailId)">{{ 'Tekrar dene' | t }}</button></p> }
    @if (detail; as item) {
      <section class="detail-panel form-card">
        <h2>{{ 'Görev ayrıntıları' | t }}</h2>
        <p class="detail-description">{{ item.description }}</p>
        <div class="detail-metadata stats">
          <span class="card">{{ 'Durum' | t }}<strong>{{ statuses[item.status] ?? (('Bilinmeyen:' | t) + ' ' + item.status) }}</strong></span>
          <span class="card">{{ 'Hasta' | t }}<strong>{{ item.patientId }}</strong></span>
          <span class="card">{{ 'Toplantı' | t }}<strong>{{ item.conferenceId }}</strong></span>
          <span class="card">{{ 'Oluşturan doktor' | t }}<strong>{{ item.createdByDoctorId }}</strong></span>
          <span class="card">{{ 'Atanan doktor' | t }}<strong>{{ item.assignedDoctorId }}</strong></span>
          @if (item.dueAt) { <span class="card">{{ 'Son tarih' | t }}<strong>{{ item.dueAt | date:'dd.MM.yyyy HH:mm' }}</strong></span> }
          @if (item.completedAt) { <span class="card">{{ 'Tamamlanma' | t }}<strong>{{ item.completedAt | date:'dd.MM.yyyy HH:mm' }}</strong></span> }
        </div>

        @if (canManage(item) && item.status < 2) {
          <div class="management-grid stats">
            <form #editForm="ngForm" (ngSubmit)="editForm.valid && update(item)">
              <h3>{{ 'Görevi düzenle' | t }}</h3>
              <label>{{ 'Açıklama' | t }}<textarea name="description" [(ngModel)]="editDescription" maxlength="1000" required></textarea></label>
              <label>{{ 'Son tarih' | t }}<input type="datetime-local" name="dueAt" [(ngModel)]="editDueAt"></label>
              <button class="primary" type="submit" [disabled]="busy || uncertain || editForm.invalid">{{ 'Kaydet' | t }}</button>
            </form>
            <form #assigneeForm="ngForm" (ngSubmit)="assigneeForm.valid && reassign(item)">
              <h3>{{ 'Görevi yeniden ata' | t }}</h3>
              <label>{{ 'Yeni doktor numarası' | t }}<input name="assignedDoctorId" [(ngModel)]="newAssigneeId" required></label>
              <button class="primary" type="submit" [disabled]="busy || uncertain || assigneeForm.invalid">{{ 'Görevi ata' | t }}</button>
            </form>
          </div>
        }
      </section>
    }
    </main>
  `,
  styles: [`
    :host{display:block}.care-tasks-page{display:grid;gap:1rem;min-width:0}
    .page-header,.section-heading,.task-heading{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem}
    .page-header{align-items:flex-end}.page-header>div,.section-heading>div,.task-title{display:grid;gap:.35rem;min-width:0}
    .eyebrow{margin:0;color:var(--accent);font-size:.75rem;font-weight:700;letter-spacing:.08em}
    .page-header h1,.section-heading h2{margin:0}.page-description,.section-heading p{margin:0;color:var(--muted)}
    .filters-panel{display:grid;gap:1rem;width:100%;max-width:none;margin:0}.filter-actions{display:flex;justify-content:flex-start;margin-top:.25rem}
    .task-list{display:grid;gap:.75rem}.task-card{min-width:0}.task-heading{align-items:flex-start}
    .task-title{flex:1 1 16rem}.task-description,.task-metadata strong,.detail-metadata strong{overflow-wrap:anywhere}
    .status-chip{width:fit-content;padding:.2rem .65rem;border:1px solid var(--border);border-radius:99px;font-size:.8rem;font-weight:700}
    .status-progress{border-color:var(--notice-border);background:var(--notice-bg)}.status-cancelled{border-color:var(--alert-border);background:var(--alert-bg);color:var(--alert-text)}
    .care-tasks-page .toolbar{margin:0}.task-actions{justify-content:flex-end}.detail-description{margin:0;overflow-wrap:anywhere}
    .care-tasks-page .button-secondary,.care-tasks-page .button-danger{min-height:2.5rem;max-width:100%;white-space:normal;overflow-wrap:anywhere}
    .care-tasks-page .button-danger{border-color:var(--alert-border);background:var(--alert-bg);color:var(--alert-text)}
    @media(max-width:650px){.page-header{align-items:stretch}.task-actions,.task-action-group{width:100%;justify-content:flex-start}.task-actions>button,.task-action-group>button{flex:1 1 8rem}.filter-actions>button{width:100%}.pagination{display:grid;grid-template-columns:1fr 1fr}.pagination span{grid-column:1/-1;grid-row:1}.pagination button{width:100%}}
  `]
})
export class CareTasksComponent implements OnInit {
  private readonly language = inject(LanguageService);
  get statuses() { return [this.language.translate('Açık'), this.language.translate('Devam ediyor'), this.language.translate('Tamamlandı'), this.language.translate('İptal edildi')]; }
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
  loadErrorMessage = this.language.translate('Görevler yüklenemedi.');
  summaryErrorMessage = this.language.translate('Görev özeti yüklenemedi.');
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
    if (this.auth.isDemo()) {
      this.items = [];
      this.failed = false;
      return;
    }
    this.filterError = '';
    const status = this.statusFilter === '' ? undefined : Number(this.statusFilter);
    let request: Observable<CareTaskResult>;
    switch (this.view) {
      case 'all': {
        if (!!this.dueFrom !== !!this.dueTo) {
          this.filterError = this.language.translate('Tarih aralığı için başlangıç ve bitiş birlikte girilmelidir.');
          return;
        }
        const from = this.dueFrom ? new Date(this.dueFrom) : null;
        const to = this.dueTo ? new Date(this.dueTo) : null;
        if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime())) || (from && to && from > to)) {
          this.filterError = this.language.translate('Geçerli bir tarih aralığı girin.');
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
          this.filterError = this.language.translate('Hasta numarası girin.');
          return;
        }
        request = this.api.careTasksForPatient(this.patientId.trim(), this.page, this.pageSize);
        break;
      case 'conference':
        if (!this.conferenceId.trim()) {
          this.filterError = this.language.translate('Toplantı numarası girin.');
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
      error: (error: unknown) => {
        this.items = [];
        this.loading = false;
        this.failed = true;
        this.loadErrorMessage = this.errorMessageFor(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  loadSummary(): void {
    if (this.auth.isDemo()) {
      this.summary = null;
      this.summaryFailed = false;
      return;
    }
    this.summaryFailed = false;
    this.api.careTasksSummary().subscribe({
      next: summary => { this.summary = summary; this.changeDetector.markForCheck(); },
      error: (error: unknown) => {
        this.summary = null;
        this.summaryFailed = true;
        this.summaryErrorMessage = this.errorMessageFor(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  private errorMessageFor(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return this.language.translate('Görevler yüklenemedi.');
    if (error.status === 0) return `API sunucusuna ulaşılamıyor (${environment.apiUrl}). API'nin çalıştığını kontrol edin.`;
    if (error.status === 401) return this.language.translate('Oturum doğrulanamadı. Gerçek hesabınızla yeniden giriş yapın.');
    if (error.status === 403) return this.language.translate('Takip görevlerini görüntüleme yetkiniz yok.');
    return `Görevler yüklenemedi (HTTP ${error.status}).`;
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
      this.toastr.error(this.language.translate('Görev açıklamasını ve son tarihini kontrol edin.'));
      return;
    }
    const request: CareActionItemUpdate = { description, dueAtUtc: due?.toISOString() ?? null };
    this.mutate(this.api.updateCareTask(item.id, request), this.language.translate('Görev güncellendi.'));
  }

  reassign(item: CareActionItem): void {
    const doctorId = this.newAssigneeId.trim();
    if (!doctorId) {
      this.toastr.error(this.language.translate('Atanacak doktor numarası girin.'));
      return;
    }
    this.mutate(this.api.reassignCareTask(item.id, doctorId), this.language.translate('Görev yeniden atandı.'));
  }

  async act(item: CareActionItem, action: 'start' | 'complete' | 'cancel'): Promise<void> {
    if (this.busy || this.uncertain) return;
    if (action !== 'start') {
      const result = await Swal.fire({
        title: action === 'cancel' ? this.language.translate('Görev iptal edilsin mi?') : this.language.translate('Görev tamamlansın mı?'),
        icon: 'question', showCancelButton: true, confirmButtonText: this.language.translate('Evet'), cancelButtonText: this.language.translate('Vazgeç')
      });
      if (!result.isConfirmed) return;
    }
    this.mutate(this.api.careTaskAction(item.id, action), this.language.translate('Görev güncellendi.'));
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

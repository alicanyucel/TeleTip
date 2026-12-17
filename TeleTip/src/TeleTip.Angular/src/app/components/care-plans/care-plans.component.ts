import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, forkJoin } from 'rxjs';
import Swal from 'sweetalert2';
import { Patient } from '../../models/telecare.model';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchPipe } from '../../pipe/search.pipe';
import { AuthService } from '../../services/auth.service';
import { CareGoal, CareGoalRequest, CarePlan, CarePlanRequest, CarePlanService, CareReview, CarePlanSummary } from '../../services/care-plan.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-care-plans',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">{{ '← Genel bakış' | t }}</a>
    <h1>{{ 'Bakım planları' | t }}</h1>
    <p>{{ 'Planlar ve hedefler sağlık profesyonelinizin değerlendirmesinin yerini almaz.' | t }}</p>
    @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
      <label>{{ 'Hasta' | t }}
        <select [(ngModel)]="patientId" (ngModelChange)="patientChanged()" [disabled]="loading || detailLoading || busy">
          <option value="">{{ 'Hasta seçin' | t }}</option>
          @for (patient of patients; track patient.id) { <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option> }
        </select>
      </label>
      @if (patientsFailed) { <p role="alert">{{ 'Hasta listesi yüklenemedi.' | t }} <button type="button" (click)="loadPatients()">{{ 'Tekrar dene' | t }}</button></p> }
    }
    @if (patientId) {
      <label>{{ 'Planlar' | t }}
        <select [(ngModel)]="filter" (ngModelChange)="page = 1; load()" [disabled]="loading || detailLoading || busy">
          <option value="all">{{ 'Tümü' | t }}</option><option value="active">{{ 'Etkin' | t }}</option><option value="history">{{ 'Geçmiş' | t }}</option>
        </select>
      </label>
      <button type="button" (click)="load()" [disabled]="loading || detailLoading || busy">{{ 'Listeyi yenile' | t }}</button>
      @if (loading) { <p>{{ 'Planlar yükleniyor…' | t }}</p> }
      @if (failed) { <p role="alert">{{ 'Planlar yüklenemedi. Listeyi yenileyin.' | t }}</p> }
      <app-search-box [label]="('Planlarda ara' | t)" [(query)]="query" [pageOnly]="true" [count]="(items | search:query:['title', 'summary']).length" />
      @if (!loading && !failed && items.length === 0) { <p>{{ 'Plan bulunamadı.' | t }}</p> }
      @for (item of (items | search:query:['title', 'summary']); track item.id) {
        <article class="card list-item">
          <strong>{{ item.title }}</strong>
          <span>{{ status(item.status) }} · {{ item.startsAtUtc | date:'dd.MM.yyyy HH:mm' }}</span>
          <button type="button" (click)="open(item.id)" [disabled]="loading || detailLoading || busy">{{ 'Ayrıntılar' | t }}</button>
        </article>
      }
      <div class="toolbar">
        <button type="button" (click)="page = page - 1; load()" [disabled]="page <= 1 || loading || detailLoading || busy">{{ 'Önceki' | t }}</button>
        <span>{{ 'Sayfa' | t }} {{ page }} · {{ total }} {{ 'kayıt' | t }}</span>
        <button type="button" (click)="page = page + 1; load()" [disabled]="page * pageSize >= total || loading || detailLoading || busy">{{ 'Sonraki' | t }}</button>
      </div>
      @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
        <form class="form-card" #planForm="ngForm" (ngSubmit)="planForm.valid && savePlan()">
          <h2>{{ editingPlanId ? ('Planı düzenle' | t) : ('Plan oluştur' | t) }}</h2>
          <label>{{ 'Başlık' | t }}<input name="title" [(ngModel)]="title" maxlength="160" required></label>
          <label>{{ 'Özet' | t }}<textarea name="summary" [(ngModel)]="summaryText" maxlength="4000"></textarea></label>
          <label>{{ 'Başlangıç' | t }}<input type="datetime-local" name="starts" [(ngModel)]="starts" required></label>
          <label>{{ 'Hedef değerlendirme tarihi' | t }}<input type="datetime-local" name="target" [(ngModel)]="target"></label>
          <button type="submit" [disabled]="planForm.invalid || busy || loading || detailLoading || uncertain || failed">{{ 'Kaydet' | t }}</button>
          @if (editingPlanId) { <button type="button" (click)="resetPlan()" [disabled]="busy">{{ 'Vazgeç' | t }}</button> }
        </form>
      }
      @if (uncertain) { <p role="alert">{{ 'İşlem sonucu doğrulanamadı. Tekrar denemeden önce listeyi yenileyip kontrol edin.' | t }}</p> }
      @if (message) { <p role="alert">{{ message }}</p> }
      @if (detailLoading) { <p>{{ 'Plan ayrıntıları yükleniyor…' | t }}</p> }
      @if (detailFailed) { <p role="alert">{{ 'Plan ayrıntıları yüklenemedi; tekrar açmayı deneyin.' | t }}</p> }
      @if (detail; as data) {
        <section>
          <h2>{{ data.plan.title }}</h2>
          <p>{{ data.plan.summary }}</p>
          <p>{{ status(data.plan.status) }} · {{ data.goals.completed }}/{{ data.goals.total }} {{ 'hedef tamamlandı' | t }} · {{ data.reviewCount }} {{ 'değerlendirme' | t }}</p>
          <button type="button" (click)="open(data.plan.id)" [disabled]="busy || detailLoading">{{ 'Ayrıntıları yenile' | t }}</button>
          @if (isOwner(data.plan)) {
            <div class="toolbar">
              @if (data.plan.status < 3) { <button type="button" (click)="editPlan(data.plan)" [disabled]="busy || uncertain">{{ 'Düzenle' | t }}</button> }
              @if (data.plan.status === 0 || data.plan.status === 2) { <button type="button" (click)="changeStatus('activate')" [disabled]="busy || uncertain">{{ 'Etkinleştir' | t }}</button> }
              @if (data.plan.status === 1) {
                <button type="button" (click)="changeStatus('pause')" [disabled]="busy || uncertain">{{ 'Duraklat' | t }}</button>
                <button type="button" (click)="changeStatus('complete')" [disabled]="busy || uncertain">{{ 'Tamamla' | t }}</button>
              }
              @if (data.plan.status < 3) { <button type="button" (click)="cancelPlan()" [disabled]="busy || uncertain">{{ 'İptal et' | t }}</button> }
            </div>
          }
          <h3>{{ 'Hedefler' | t }}</h3>
          <app-search-box [label]="('Hedeflerde ara' | t)" [(query)]="goalQuery" [(page)]="goalPage" [paginate]="true" [count]="(goals | search:goalQuery:['title', 'description']).length" />
          @for (goal of (goals | search:goalQuery:['title', 'description'] | paginate:goalPage); track goal.id) {
            <article class="card list-item">
              <strong>{{ goal.title }}</strong><span>{{ goal.description }}</span>
              <span>{{ 'İlerleme:' | t }} %{{ goal.progressPercent }} @if (goal.dueAtUtc) { · {{ 'Son tarih:' | t }} {{ goal.dueAtUtc | date:'dd.MM.yyyy HH:mm' }} }</span>
              @if (goal.progressPercent < 100) {
                <label>{{ 'Yeni ilerleme (%)' | t }}
                  <input type="number" min="0" max="100" step="1" [ngModel]="progress[goal.id] ?? goal.progressPercent"
                    (ngModelChange)="progress[goal.id] = $event" [ngModelOptions]="{standalone: true}">
                </label>
                <button type="button" (click)="saveProgress(goal)" [disabled]="busy || uncertain">{{ 'İlerlemeyi kaydet' | t }}</button>
              }
              @if (isOwner(data.plan)) {
                @if (goal.status !== 2) { <button type="button" (click)="editGoal(goal)" [disabled]="busy || uncertain">{{ 'Hedefi düzenle' | t }}</button> }
                <button type="button" (click)="removeGoal(goal)" [disabled]="busy || uncertain">{{ 'Hedefi arşivle' | t }}</button>
              }
            </article>
          }
          @if (isOwner(data.plan) && (editingGoalId || data.plan.status < 3)) {
            <form class="form-card" #goalForm="ngForm" (ngSubmit)="goalForm.valid && saveGoal()">
              <h3>{{ editingGoalId ? ('Hedefi düzenle' | t) : ('Hedef ekle' | t) }}</h3>
              <label>{{ 'Başlık' | t }}<input name="goalTitle" [(ngModel)]="goalTitle" maxlength="160" required></label>
              <label>{{ 'Açıklama' | t }}<textarea name="goalDescription" [(ngModel)]="goalDescription" maxlength="2000"></textarea></label>
              <label>{{ 'Son tarih' | t }}<input type="datetime-local" name="goalDue" [(ngModel)]="goalDue"></label>
              <button type="submit" [disabled]="goalForm.invalid || busy || uncertain">{{ 'Kaydet' | t }}</button>
              @if (editingGoalId) { <button type="button" (click)="resetGoal()" [disabled]="busy">{{ 'Vazgeç' | t }}</button> }
            </form>
          }
          <h3>{{ 'Değerlendirmeler' | t }}</h3>
          <app-search-box [label]="('Değerlendirmelerde ara' | t)" [(query)]="reviewQuery" [(page)]="reviewPage" [paginate]="true" [count]="(reviews | search:reviewQuery:['notes']).length" />
          @for (review of (reviews | search:reviewQuery:['notes'] | paginate:reviewPage); track review.id) {
            <article class="card"><p>{{ review.notes }}</p><span>{{ review.reviewedAtUtc | date:'dd.MM.yyyy HH:mm' }}</span>
              @if (review.nextReviewAtUtc) { <span> · {{ 'Sonraki:' | t }} {{ review.nextReviewAtUtc | date:'dd.MM.yyyy HH:mm' }}</span> }
            </article>
          }
          @if (isOwner(data.plan) && (data.plan.status === 1 || data.plan.status === 2)) {
            <form class="form-card" #reviewForm="ngForm" (ngSubmit)="reviewForm.valid && addReview()">
              <h3>{{ 'Değerlendirme ekle' | t }}</h3>
              <label>{{ 'Not' | t }}<textarea name="reviewNotes" [(ngModel)]="reviewNotes" maxlength="4000" required></textarea></label>
              <label>{{ 'Sonraki değerlendirme' | t }}<input type="datetime-local" name="nextReview" [(ngModel)]="nextReview"></label>
              <button type="submit" [disabled]="reviewForm.invalid || busy || uncertain">{{ 'Kaydet' | t }}</button>
            </form>
          }
        </section>
      }
    }
  `
})
export class CarePlansComponent implements OnInit {
  private readonly language = inject(LanguageService);
  patients: Patient[] = [];
  patientId = '';
  filter: 'all' | 'active' | 'history' = 'all';
  items: CarePlan[] = [];
  page = 1; pageSize = 10; total = 0; query = '';
  detail: CarePlanSummary | null = null;
  goals: CareGoal[] = []; reviews: CareReview[] = [];
  goalQuery = ''; goalPage = 1; reviewQuery = ''; reviewPage = 1;
  progress: Record<string, number> = {};
  loading = false; detailLoading = false; busy = false; failed = false; detailFailed = false; patientsFailed = false; uncertain = false;
  message = '';
  editingPlanId: string | null = null;
  title = ''; summaryText = ''; starts = this.localDate(new Date()); target = '';
  editingGoalId: string | null = null;
  goalTitle = ''; goalDescription = ''; goalDue = '';
  reviewNotes = ''; nextReview = '';

  constructor(public readonly auth: AuthService, private readonly api: CarePlanService,
    private readonly telecare: TelecareService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    const user = this.auth.session();
    if (user?.role === 'Patient') { this.patientId = user.userId; this.load(); }
    if (user?.role === 'Doctor' || user?.role === 'Admin') this.loadPatients();
  }
  loadPatients(): void {
    this.patientsFailed = false;
    this.telecare.patients().subscribe({
      next: patients => { this.patients = patients; this.changeDetector.markForCheck(); },
      error: () => { this.patientsFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  patientChanged(): void {
    this.page = 1; this.items = []; this.total = 0; this.detail = null; this.uncertain = false; this.failed = false;
    this.resetPlan(); this.resetGoal();
    if (this.patientId) this.load();
  }
  load(): void {
    if (!this.patientId || this.loading || this.busy || this.detailLoading) return;
    this.loading = true; this.failed = false; this.detail = null; this.items = []; this.message = '';
    this.api.list(this.patientId, this.filter, this.page, this.pageSize).subscribe({
      next: result => {
        this.items = result.items; this.total = result.totalCount; this.pageSize = result.pageSize;
        this.loading = false; this.uncertain = false; this.resetPlan(); this.resetGoal(); this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  open(id: string): void {
    if (this.busy || this.loading || this.detailLoading) return;
    this.detailLoading = true; this.detailFailed = false; this.detail = null; this.resetPlan(); this.resetGoal();
    forkJoin({ detail: this.api.summary(this.patientId, id), goals: this.api.goals(this.patientId, id),
      reviews: this.api.reviews(this.patientId, id) }).subscribe({
      next: result => {
        this.detail = result.detail; this.goals = result.goals; this.reviews = result.reviews; this.progress = {};
        this.detailLoading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.detailLoading = false; this.detailFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  status(value: number): string { return [this.language.translate('Taslak'), this.language.translate('Etkin'), this.language.translate('Duraklatıldı'), this.language.translate('Tamamlandı'), this.language.translate('İptal edildi')][value] ?? `${this.language.translate('Bilinmeyen:')} ${value}`; }
  isOwner(plan: CarePlan): boolean {
    const user = this.auth.session();
    return user?.role === 'Admin' || (user?.role === 'Doctor' && user?.userId === plan.createdByDoctorId);
  }
  editPlan(plan: CarePlan): void {
    this.editingPlanId = plan.id; this.title = plan.title; this.summaryText = plan.summary ?? '';
    this.starts = this.localDate(new Date(plan.startsAtUtc)); this.target = plan.targetReviewAtUtc ? this.localDate(new Date(plan.targetReviewAtUtc)) : '';
  }
  resetPlan(): void { this.editingPlanId = null; this.title = ''; this.summaryText = ''; this.starts = this.localDate(new Date()); this.target = ''; }
  savePlan(): void {
    const start = new Date(this.starts); const target = this.target ? new Date(this.target) : null;
    if (!this.title.trim() || !Number.isFinite(start.getTime()) || (target && (!Number.isFinite(target.getTime()) || target < start))) {
      this.message = this.language.translate('Başlığı ve plan tarihlerini kontrol edin.'); return;
    }
    const request: CarePlanRequest = { title: this.title.trim(), summary: this.summaryText.trim() || null,
      startsAtUtc: start.toISOString(), targetReviewAtUtc: target?.toISOString() ?? null };
    const operation = this.editingPlanId ? this.api.update(this.patientId, this.editingPlanId, request) : this.api.create(this.patientId, request);
    this.mutate(operation);
  }
  changeStatus(action: 'activate' | 'pause' | 'complete'): void {
    if (this.detail && this.isOwner(this.detail.plan)) this.mutate(this.api.changeStatus(this.patientId, this.detail.plan.id, action));
  }
  async cancelPlan(): Promise<void> {
    const plan = this.detail?.plan;
    if (!plan || !this.isOwner(plan) || this.busy || this.uncertain) return;
    const result = await Swal.fire({ title: this.language.translate('Plan iptal edilsin mi?'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('İptal et'), cancelButtonText: this.language.translate('Vazgeç') });
    if (result.isConfirmed && this.detail?.plan.id === plan.id && !this.busy && !this.uncertain) this.mutate(this.api.cancel(this.patientId, plan.id));
  }
  editGoal(goal: CareGoal): void {
    this.editingGoalId = goal.id; this.goalTitle = goal.title; this.goalDescription = goal.description ?? '';
    this.goalDue = goal.dueAtUtc ? this.localDate(new Date(goal.dueAtUtc)) : '';
  }
  resetGoal(): void { this.editingGoalId = null; this.goalTitle = ''; this.goalDescription = ''; this.goalDue = ''; }
  saveGoal(): void {
    const plan = this.detail?.plan; const due = this.goalDue ? new Date(this.goalDue) : null;
    if (!plan || !this.isOwner(plan)) return;
    if (!this.goalTitle.trim() || (due && !Number.isFinite(due.getTime()))) { this.message = this.language.translate('Hedef başlığını ve tarihini kontrol edin.'); return; }
    const request: CareGoalRequest = { title: this.goalTitle.trim(), description: this.goalDescription.trim() || null, dueAtUtc: due?.toISOString() ?? null };
    const operation = this.editingGoalId ? this.api.updateGoal(this.patientId, plan.id, this.editingGoalId, request) : this.api.addGoal(this.patientId, plan.id, request);
    this.mutate(operation);
  }
  saveProgress(goal: CareGoal): void {
    const plan = this.detail?.plan; const value = this.progress[goal.id] ?? goal.progressPercent;
    if (!plan) return;
    if (!Number.isInteger(value) || value < 0 || value > 100) { this.message = this.language.translate('İlerleme 0 ile 100 arasında bir tam sayı olmalıdır.'); return; }
    this.mutate(this.api.updateProgress(this.patientId, plan.id, goal.id, value));
  }
  async removeGoal(goal: CareGoal): Promise<void> {
    const plan = this.detail?.plan;
    if (!plan || !this.isOwner(plan) || this.busy || this.uncertain) return;
    const result = await Swal.fire({ title: this.language.translate('Hedef arşivlensin mi?'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Arşivle'), cancelButtonText: this.language.translate('Vazgeç') });
    if (result.isConfirmed && this.detail?.plan.id === plan.id && !this.busy && !this.uncertain) this.mutate(this.api.deleteGoal(this.patientId, plan.id, goal.id));
  }
  addReview(): void {
    const plan = this.detail?.plan; const now = new Date(); const next = this.nextReview ? new Date(this.nextReview) : null;
    if (!plan || !this.isOwner(plan)) return;
    if (!this.reviewNotes.trim() || (next && (!Number.isFinite(next.getTime()) || next <= now))) {
      this.message = this.language.translate('Değerlendirme notunu ve sonraki tarihi kontrol edin.'); return;
    }
    this.mutate(this.api.addReview(this.patientId, plan.id, { reviewedAtUtc: now.toISOString(), nextReviewAtUtc: next?.toISOString() ?? null, notes: this.reviewNotes.trim() }));
  }
  private mutate(operation: Observable<unknown>): void {
    if (this.busy || this.loading || this.detailLoading || this.uncertain || this.failed) return;
    this.busy = true; this.message = '';
    operation.subscribe({
      next: () => { this.busy = false; this.reviewNotes = ''; this.nextReview = ''; this.load(); },
      error: () => {
        this.busy = false; this.uncertain = true; this.message = this.language.translate('İşlem tamamlanamadı veya sonucu alınamadı.');
        this.changeDetector.markForCheck();
      }
    });
  }
  private localDate(date: Date): string { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
}

import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AgendaItem, AgendaRequest, ChatMessage, Consultation } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { ConsultationConnectionState, ConsultationRealtimeService } from '../../services/consultation-realtime.service';
import { TelecareMutationsService } from '../../services/telecare-mutations.service';
import { ConsultationWorkflowService, ConsultationWorkflowStatus } from '../../services/consultation-workflow.service';
import { ConsultationReadinessComponent } from '../consultation-readiness/consultation-readiness.component';
import { ConsultationVideoComponent } from '../consultation-video/consultation-video.component';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-consultation-detail',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink, ConsultationReadinessComponent, ConsultationVideoComponent, SearchPipe, PaginatePipe, SearchBoxComponent],
  providers: [ConsultationRealtimeService],
  template: `
    <main class="consultation-page">
      <header class="page-header">
        <a class="back-link" routerLink="/consultations">{{ '← Görüşmelere dön' | t }}</a>
        <p class="eyebrow">{{ 'TELESAĞLIK' | t }}</p>
        <h1>{{ 'Görüşme ayrıntıları' | t }}</h1>
        <p class="muted">{{ 'Görüşme bilgilerinizi, gündeminizi ve mesajlarınızı buradan yönetin.' | t }}</p>
      </header>
      @if (consultationLoading) { <p class="loading-state" role="status">{{ 'Görüşme bilgileri yükleniyor…' | t }}</p> }
      @if (failed) { <p role="alert">{{ 'Görüşme yüklenemedi.' | t }} <button type="button" (click)="loadConsultation()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (consultation; as c) {
      <section class="overview-card" aria-labelledby="consultation-overview-title">
        <div class="overview-heading">
          <div>
            <p class="eyebrow">{{ 'PLANLANAN GÖRÜŞME' | t }}</p>
            <h2 id="consultation-overview-title">{{ c.scheduledAt | date:'EEEE, d MMMM y' }}</h2>
            <p class="appointment-time">{{ c.scheduledAt | date:'HH:mm' }}</p>
          </div>
          <span class="status-badge" [class.status-planned]="c.status === 0" [class.status-active]="c.status === 1"
            [class.status-complete]="c.status === 2" [class.status-cancelled]="c.status === 3">
            {{ statusLabels[c.status] ?? c.status }}
          </span>
        </div>
        <div class="action-toolbar" [attr.aria-label]="('Görüşme işlemleri' | t)">
          @if (c.status === 0) {
            <button type="button" [disabled]="busy" (click)="confirmAttendance()">{{ 'Katılımı onayla' | t }}</button>
            @if (auth.session()?.role === 'Doctor') { <button type="button" [disabled]="busy" (click)="start()">{{ 'Görüşmeyi başlat' | t }}</button> }
            @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
              <button type="button" [disabled]="busy" (click)="reschedule()">{{ 'Yeniden planla' | t }}</button>
            }
          }
          @if (c.status === 1 && auth.session()?.role === 'Doctor') {
            <button type="button" [disabled]="busy" (click)="complete()">{{ 'Görüşmeyi tamamla' | t }}</button>
          }
          @if (c.status === 0 || c.status === 1) {
            <button type="button" [disabled]="busy" (click)="cancel()">{{ 'Görüşmeyi iptal et' | t }}</button>
          }
          @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
            <button type="button" [disabled]="busy" (click)="deleteConsultation()">{{ 'Kaydı sil' | t }}</button>
          }
        </div>
        <div class="workflow-heading">
          <div>
            <h3>{{ 'Katılım ve görüşme durumu' | t }}</h3>
            <p class="muted">{{ 'Katılımcı onaylarını ve görüşme zamanlarını görüntüleyin.' | t }}</p>
          </div>
          <button type="button" [disabled]="workflowLoading || busy" (click)="loadWorkflowStatus()">
            {{ workflowLoading ? ('Yükleniyor…' | t) : workflowStatus ? ('Bilgileri yenile' | t) : ('Bilgileri getir' | t) }}
          </button>
        </div>
        @if (workflowFailed) { <p role="alert">{{ 'Görüşme durum bilgileri yüklenemedi.' | t }}</p> }
        @if (workflowStatus; as state) {
          <div class="workflow-grid">
            <p><strong>{{ 'Hasta onayı' | t }}</strong><span>{{ state.patientConfirmedAtUtc ? (state.patientConfirmedAtUtc | date:'dd.MM.yyyy HH:mm') : ('Henüz verilmedi' | t) }}</span></p>
            <p><strong>{{ 'Doktor onayı' | t }}</strong><span>{{ state.doctorConfirmedAtUtc ? (state.doctorConfirmedAtUtc | date:'dd.MM.yyyy HH:mm') : ('Henüz verilmedi' | t) }}</span></p>
            @if (state.startedAtUtc) { <p><strong>{{ 'Başlangıç' | t }}</strong><span>{{ state.startedAtUtc | date:'dd.MM.yyyy HH:mm' }}</span></p> }
            @if (state.endedAtUtc) { <p><strong>{{ 'Bitiş' | t }}</strong><span>{{ state.endedAtUtc | date:'dd.MM.yyyy HH:mm' }}</span></p> }
            @if (state.cancellationReason) { <p class="cancellation-reason"><strong>{{ 'İptal nedeni' | t }}</strong><span>{{ state.cancellationReason }}</span></p> }
          </div>
        }
      </section>
      @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
        <app-consultation-readiness [consultationId]="c.id" [status]="c.status" />
      }
      @if (c.status === 1) {
        <app-consultation-video [consultationId]="c.id" />
      }
      <section class="content-card" aria-labelledby="agenda-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">{{ 'GÖRÜŞMEYE HAZIRLIK' | t }}</p>
            <h2 id="agenda-title">{{ 'Hasta gündemi' | t }}</h2>
            <p class="muted">{{ 'Görüşmede ele almak istediğiniz soru, belirti ve hedefleri takip edin.' | t }}</p>
          </div>
        </div>
        <app-search-box [label]="('Gündemde ara' | t)" [(query)]="agendaQuery" [(page)]="agendaPage" [paginate]="true"
          [count]="(agenda | search:agendaQuery:['text', 'clinicianNote']).length" />
        @if (agendaFailed) { <p role="alert">{{ 'Gündem yüklenemedi.' | t }} <button type="button" (click)="loadAgenda()">{{ 'Tekrar dene' | t }}</button></p> }
        @if (auth.session()?.role === 'Patient' && (c.status === 0 || c.status === 1)) {
          <form class="form-card" #agendaForm="ngForm" (ngSubmit)="agendaForm.valid && saveAgenda()">
            <label>{{ 'Gündem maddesi' | t }}<textarea name="text" [(ngModel)]="agendaRequest.text" maxlength="500" required></textarea></label>
            <label>{{ 'Kategori' | t }}<select name="category" [(ngModel)]="agendaRequest.category">
              <option value="Question">{{ 'Soru' | t }}</option><option value="Symptom">{{ 'Belirti' | t }}</option><option value="Goal">{{ 'Hedef' | t }}</option>
            </select></label>
            <label>{{ 'Öncelik' | t }}<select name="priority" [(ngModel)]="agendaRequest.priority">
              <option value="Standard">{{ 'Normal' | t }}</option><option value="Important">{{ 'Önemli' | t }}</option>
            </select></label>
            <div class="toolbar">
              <button class="primary" type="submit" [disabled]="busy || agendaForm.invalid">{{ editingId ? ('Güncelle' | t) : ('Ekle' | t) }}</button>
              @if (editingId) { <button type="button" (click)="resetAgenda()">{{ 'Vazgeç' | t }}</button> }
            </div>
          </form>
        }
        @if (agendaLoading) { <p class="loading-state" role="status">{{ 'Gündem maddeleri yükleniyor…' | t }}</p> }
        @if (!agendaLoading && !agendaFailed && agenda.length === 0) { <p>{{ 'Henüz gündem maddesi yok.' | t }}</p> }
        @for (item of (agenda | search:agendaQuery:['text', 'clinicianNote'] | paginate:agendaPage); track item.id) {
          <article class="agenda-item">
            <strong>{{ item.text }}</strong>
            <div class="item-metadata">
              <span class="metadata-chip">{{ categoryLabels[item.category] }}</span>
              <span class="metadata-chip" [class.important-chip]="item.priority === 'Important'">{{ item.priority === 'Important' ? ('Önemli' | t) : ('Normal öncelik' | t) }}</span>
              <span class="metadata-chip">{{ agendaStatusLabels[item.status] }}</span>
            </div>
            @if (item.clinicianNote) { <p class="clinician-note"><strong>{{ 'Doktor notu:' | t }}</strong> {{ item.clinicianNote }}</p> }
            @if (item.status === 'Open') {
              <div class="toolbar">
                @if (auth.session()?.role === 'Patient' && (c.status === 0 || c.status === 1)) {
                  <button type="button" (click)="editAgenda(item)" [disabled]="busy">{{ 'Düzenle' | t }}</button>
                  <button type="button" (click)="deleteAgenda(item)" [disabled]="busy">{{ 'Sil' | t }}</button>
                }
                @if (auth.session()?.role === 'Doctor') {
                  <button type="button" (click)="review(item, 'Discussed')" [disabled]="busy">{{ 'Görüşüldü' | t }}</button>
                  <button type="button" (click)="review(item, 'FollowUpNeeded')" [disabled]="busy">{{ 'Takip gerekli' | t }}</button>
                }
              </div>
            }
          </article>
        }
      </section>
      <section class="content-card" aria-labelledby="messages-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">{{ 'GÜVENLİ İLETİŞİM' | t }}</p>
            <h2 id="messages-title">{{ 'Mesajlar' | t }}</h2>
            <p class="muted">{{ 'Görüşmenin diğer katılımcısıyla mesajlaşın.' | t }}</p>
          </div>
          <button type="button" [disabled]="messagesLoading" (click)="loadMessages()">
            {{ messagesLoading ? ('Yenileniyor…' | t) : ('Mesajları yenile' | t) }}
          </button>
        </div>
        <app-search-box [label]="('Mesajlarda ara' | t)" [(query)]="messageQuery" [pageOnly]="true"
          [count]="(messages | search:messageQuery:['message']).length" />
        @if (connectionState === 'connecting') { <p class="connection-state" role="status">{{ 'Canlı bağlantı kuruluyor…' | t }}</p> }
        @if (connectionState === 'connected') { <p class="connection-state connected" role="status">{{ 'Canlı mesajlaşma bağlı.' | t }}</p> }
        @if (connectionState === 'disconnected') {
          <p class="connection-state" role="status">{{ 'Canlı bağlantı yok. Mesajları yenileyerek yeni iletileri görebilirsiniz.' | t }}</p>
          <button type="button" (click)="connectRealtime()">{{ 'Canlı bağlantıyı tekrar dene' | t }}</button>
        }
        @if (messagesFailed) { <p role="alert">{{ 'Mesajlar yüklenemedi.' | t }}</p> }
        @if (messagesLoading) { <p class="loading-state" role="status">{{ 'Mesajlar yükleniyor…' | t }}</p> }
        @for (item of (messages | search:messageQuery:['message']); track item.id) {
          <article class="message-item" [class.own-message]="item.senderId === auth.session()?.userId">
            <div class="message-heading">
              <strong>{{ item.senderId === auth.session()?.userId ? ('Siz' | t) : ('Diğer katılımcı' | t) }}</strong>
              <time>{{ item.sentAt | date:'dd.MM.yyyy HH:mm' }}</time>
            </div>
            <p>{{ item.message }}</p>
            @if (item.senderId === auth.session()?.userId) {
              <div class="toolbar">
                <button type="button" [disabled]="busy" (click)="editMessage(item)">{{ 'Düzenle' | t }}</button>
                <button type="button" [disabled]="busy" (click)="deleteMessage(item)">{{ 'Sil' | t }}</button>
              </div>
            }
          </article>
        }
        @if (!messagesLoading && messages.length === 0 && !messagesFailed) { <p class="empty-state">{{ 'Henüz mesaj yok. İlk mesajı siz gönderebilirsiniz.' | t }}</p> }
        @if (messageTotal > 0) {
          <nav class="pagination" [attr.aria-label]="('Mesaj sayfaları' | t)">
            <button type="button" (click)="changeMessagePage(messagePage - 1)" [disabled]="messagesLoading || messagePage <= 1">{{ 'Önceki' | t }}</button>
            <span>{{ 'Sayfa' | t }} {{ messagePage }} / {{ messagePageCount }} <span class="muted">· {{ messageTotal }} {{ 'mesaj' | t }}</span></span>
            <button type="button" (click)="changeMessagePage(messagePage + 1)" [disabled]="messagesLoading || messagePage >= messagePageCount">{{ 'Sonraki' | t }}</button>
          </nav>
        }
        <form class="form-card" #messageForm="ngForm" (ngSubmit)="messageForm.valid && send()">
          <label for="consultation-message">{{ 'Yeni mesaj' | t }}</label>
          <textarea id="consultation-message" name="message" [(ngModel)]="message" required rows="3" maxlength="4000"
            [placeholder]="('Mesajınızı yazın…' | t)" aria-describedby="message-hint"></textarea>
          <div class="form-footer">
            <small id="message-hint">{{ 'Kişisel sağlık bilgilerinizi yalnızca görüşme katılımcılarıyla paylaşın.' | t }}</small>
            <button class="primary" type="submit" [disabled]="busy || messageForm.invalid">{{ busy ? ('İşlem sürüyor…' | t) : ('Mesajı gönder' | t) }}</button>
          </div>
        </form>
      </section>
    }
    </main>
  `
})
export class ConsultationDetailComponent implements OnInit, OnDestroy {
  private readonly language = inject(LanguageService);
  readonly id: string;
  get statusLabels() { return [this.language.translate('Planlandı'), this.language.translate('Devam ediyor'), this.language.translate('Tamamlandı'), this.language.translate('İptal edildi')]; }
  get categoryLabels() { return { Question: this.language.translate('Soru'), Symptom: this.language.translate('Belirti'), Goal: this.language.translate('Hedef') }; }
  get agendaStatusLabels() { return { Open: this.language.translate('Açık'), Discussed: this.language.translate('Görüşüldü'), FollowUpNeeded: this.language.translate('Takip gerekli') }; }
  consultation: Consultation | null = null;
  agenda: AgendaItem[] = [];
  agendaQuery = '';
  agendaPage = 1;
  messageQuery = '';
  agendaRequest: AgendaRequest = { text: '', category: 'Question', priority: 'Standard' };
  editingId: string | null = null;
  messages: ChatMessage[] = [];
  message = '';
  messagePage = 1;
  messagePageSize = 50;
  messageTotal = 0;
  consultationLoading = false;
  agendaLoading = false;
  messagesLoading = false;
  busy = false;
  failed = false;
  agendaFailed = false;
  messagesFailed = false;
  workflowStatus: ConsultationWorkflowStatus | null = null;
  workflowLoading = false;
  workflowFailed = false;
  private workflowRevision = 0;
  connectionState: ConsultationConnectionState = 'disconnected';
  private destroyed = false;

  constructor(
    route: ActivatedRoute,
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly realtime: ConsultationRealtimeService,
    private readonly mutations: TelecareMutationsService,
    private readonly router: Router,
    private readonly workflow: ConsultationWorkflowService,
  ) { this.id = route.snapshot.paramMap.get('id') ?? ''; }

  ngOnInit(): void { this.loadConsultation(); this.loadAgenda(); this.loadMessages(); this.connectRealtime(); }

  get messagePageCount(): number { return Math.max(1, Math.ceil(this.messageTotal / this.messagePageSize)); }

  ngOnDestroy(): void {
    this.destroyed = true;
    void this.realtime.disconnect().catch(() => console.error(this.language.translate('Canlı bağlantı kapatılamadı.')));
  }

  connectRealtime(): void {
    if (this.connectionState !== 'disconnected') return;
    void this.realtime.connect(this.id,
      () => { if (!this.destroyed) this.loadMessages(); },
      state => { if (!this.destroyed) { this.connectionState = state; this.changeDetector.markForCheck(); } }
    ).catch(() => {
      if (!this.destroyed) this.toastr.error(this.language.translate('Canlı mesaj bağlantısı kurulamadı.'));
    });
  }

  loadConsultation(): void {
    this.workflowRevision++;
    this.workflowStatus = null;
    this.workflowFailed = false;
    this.consultationLoading = true;
    this.failed = false;
    this.api.consultation(this.id).subscribe({
      next: value => { this.consultation = value; this.consultationLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.failed = true; this.consultationLoading = false; this.changeDetector.markForCheck(); }
    });
  }
  loadWorkflowStatus(): void {
    if (this.workflowLoading || this.busy) return;
    const revision = this.workflowRevision;
    this.workflowLoading = true; this.workflowFailed = false; this.workflowStatus = null;
    this.workflow.status(this.id).subscribe({
      next: value => {
        this.workflowLoading = false;
        if (revision === this.workflowRevision) this.workflowStatus = value;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.workflowLoading = false;
        if (revision === this.workflowRevision) this.workflowFailed = true;
        this.changeDetector.markForCheck();
      }
    });
  }
  loadAgenda(): void {
    this.agendaLoading = true;
    this.agendaFailed = false;
    this.api.agenda(this.id).subscribe({
      next: value => { this.agenda = value; this.agendaLoading = false; this.changeDetector.markForCheck(); },
      error: () => { this.agendaFailed = true; this.agendaLoading = false; this.changeDetector.markForCheck(); }
    });
  }
  loadMessages(): void {
    this.messagesLoading = true;
    this.messagesFailed = false;
    this.api.chatMessages(this.id, this.messagePage).subscribe({
      next: value => {
        this.messages = value.items; this.messagePage = value.page; this.messageTotal = value.totalCount; this.messagePageSize = value.pageSize;
        this.messagesLoading = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.messagesFailed = true; this.messagesLoading = false; this.changeDetector.markForCheck(); }
    });
  }
  changeMessagePage(page: number): void {
    if (this.messagesLoading || page < 1 || page > this.messagePageCount || page === this.messagePage) return;
    this.messagePage = page;
    this.messageQuery = '';
    this.loadMessages();
  }
  confirmAttendance(): void {
    this.runAction(this.auth.session()?.role === 'Doctor' ? 'doctor-confirmation' : 'patient-confirmation');
  }
  start(): void { this.runAction('start'); }
  async complete(): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Görüşmeyi tamamla'), input: 'textarea', inputLabel: this.language.translate('Görüşme notu'), showCancelButton: true, confirmButtonText: this.language.translate('Tamamla'), cancelButtonText: this.language.translate('Vazgeç') });
    if (result.isConfirmed) this.runAction('complete', { notes: result.value || null });
  }
  async cancel(): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Görüşmeyi iptal et'), input: 'textarea', inputLabel: this.language.translate('İptal nedeni'), showCancelButton: true, confirmButtonText: this.language.translate('İptal et'), cancelButtonText: this.language.translate('Vazgeç') });
    if (result.isConfirmed) this.runAction('cancel', { reason: result.value || null });
  }
  async reschedule(): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Görüşmeyi yeniden planla'), input: 'datetime-local',
      inputLabel: this.language.translate('Yeni tarih ve saat'), showCancelButton: true,
      confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.busy) return;
    const date = new Date(result.value);
    if (!result.value || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      this.toastr.error(this.language.translate('Gelecekte geçerli bir tarih ve saat seçin.'));
      return;
    }
    this.busy = true;
    this.mutations.update('consultations', this.id, { scheduledAt: date.toISOString() }).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Görüşme yeniden planlandı.')); this.loadConsultation(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async deleteConsultation(): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Görüşme kaydı silinsin mi?'), text: this.language.translate('Kayıt ve hatırlatmaları pasife alınır.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Kaydı sil'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.mutations.delete('consultations', this.id).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Görüşme kaydı silindi.')); void this.router.navigate(['/consultations']); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async editMessage(item: ChatMessage): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Mesajı düzenle'), input: 'textarea', inputValue: item.message,
      showCancelButton: true, confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.busy) return;
    const message = typeof result.value === 'string' ? result.value.trim() : '';
    if (!message) { this.toastr.error(this.language.translate('Mesaj boş olamaz.')); return; }
    this.busy = true;
    this.mutations.update('chat-messages', item.id, { message }).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Mesaj güncellendi.')); this.loadMessages(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async deleteMessage(item: ChatMessage): Promise<void> {
    const result = await Swal.fire({
      title: this.language.translate('Mesaj silinsin mi?'), icon: 'warning', showCancelButton: true,
      confirmButtonText: this.language.translate('Sil'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.mutations.delete('chat-messages', item.id).subscribe({
      next: () => {
        this.busy = false;
        if (this.messages.length === 1 && this.messagePage > 1) this.messagePage--;
        this.toastr.success(this.language.translate('Mesaj silindi.'));
        this.loadMessages();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  private runAction(action: 'patient-confirmation' | 'doctor-confirmation' | 'start' | 'complete' | 'cancel', body: { notes?: string | null; reason?: string | null } = {}): void {
    this.busy = true;
    this.api.consultationAction(this.id, action, body).subscribe({
      next: () => { this.busy = false; this.toastr.success(this.language.translate('Görüşme güncellendi.')); this.loadConsultation(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  saveAgenda(): void {
    if (!this.agendaRequest.text.trim() || this.busy) return;
    this.busy = true;
    this.api.saveAgenda(this.id, { ...this.agendaRequest, text: this.agendaRequest.text.trim() }, this.editingId ?? undefined).subscribe({
      next: () => { this.busy = false; this.resetAgenda(); this.loadAgenda(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  editAgenda(item: AgendaItem): void {
    this.editingId = item.id; this.agendaRequest = { text: item.text, category: item.category, priority: item.priority };
  }
  resetAgenda(): void { this.editingId = null; this.agendaRequest = { text: '', category: 'Question', priority: 'Standard' }; }
  async deleteAgenda(item: AgendaItem): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Gündem maddesi silinsin mi?'), icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Sil'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed) return;
    this.busy = true;
    this.api.deleteAgenda(this.id, item.id).subscribe({
      next: () => { this.busy = false; if (this.editingId === item.id) this.resetAgenda(); this.loadAgenda(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async review(item: AgendaItem, status: 'Discussed' | 'FollowUpNeeded'): Promise<void> {
    const result = await Swal.fire({ title: this.language.translate('Gündem değerlendirmesi'), input: 'textarea', inputLabel: this.language.translate('Doktor notu (isteğe bağlı)'), inputAttributes: { maxlength: '1000' }, showCancelButton: true, confirmButtonText: this.language.translate('Kaydet'), cancelButtonText: this.language.translate('Vazgeç') });
    if (!result.isConfirmed) return;
    this.busy = true;
    this.api.reviewAgenda(this.id, item.id, status, result.value || null).subscribe({
      next: () => { this.busy = false; this.loadAgenda(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  send(): void {
    const message = this.message.trim();
    if (!message || this.busy) return;
    this.busy = true;
    if (this.connectionState === 'connected') {
      void this.realtime.send(this.id, message).then(() => {
        if (this.destroyed) return;
        this.busy = false; this.message = '';
        this.messagePage = Math.floor(this.messageTotal / this.messagePageSize) + 1;
        this.messageQuery = '';
        this.loadMessages();
        this.changeDetector.markForCheck();
      }).catch(() => {
        if (this.destroyed) return;
        this.busy = false;
        this.toastr.error(this.language.translate('Mesaj gönderimi doğrulanamadı. Tekrar göndermeden önce mesajları yenileyin.'));
        this.changeDetector.markForCheck();
      });
      return;
    }
    this.api.sendMessage(this.id, message).subscribe({
      next: () => {
        this.busy = false; this.message = '';
        this.messagePage = Math.floor(this.messageTotal / this.messagePageSize) + 1;
        this.messageQuery = '';
        this.loadMessages();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

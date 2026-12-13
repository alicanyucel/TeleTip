import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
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
  imports: [DatePipe, FormsModule, RouterLink, ConsultationReadinessComponent, ConsultationVideoComponent, SearchPipe, PaginatePipe, SearchBoxComponent],
  providers: [ConsultationRealtimeService],
  template: `
    <a routerLink="/consultations">← Görüşmeler</a>
    <h1>Görüşme ayrıntıları</h1>
    @if (failed) { <p role="alert">Görüşme yüklenemedi. <button type="button" (click)="loadConsultation()">Tekrar dene</button></p> }
    @if (consultation; as c) {
      <section class="card">
        <p><strong>Tarih:</strong> {{ c.scheduledAt | date:'dd.MM.yyyy HH:mm' }}</p>
        <p><strong>Durum:</strong> {{ statusLabels[c.status] ?? c.status }}</p>
        <div class="toolbar">
          @if (c.status === 0) {
            <button type="button" [disabled]="busy" (click)="confirmAttendance()">Katılımı onayla</button>
            @if (auth.session()?.role === 'Doctor') { <button type="button" [disabled]="busy" (click)="start()">Görüşmeyi başlat</button> }
            @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
              <button type="button" [disabled]="busy" (click)="reschedule()">Yeniden planla</button>
            }
          }
          @if (c.status === 1 && auth.session()?.role === 'Doctor') {
            <button type="button" [disabled]="busy" (click)="complete()">Görüşmeyi tamamla</button>
          }
          @if (c.status === 0 || c.status === 1) {
            <button type="button" [disabled]="busy" (click)="cancel()">Görüşmeyi iptal et</button>
          }
          @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
            <button type="button" [disabled]="busy" (click)="deleteConsultation()">Kaydı sil</button>
          }
        </div>
        <button type="button" [disabled]="workflowLoading || busy" (click)="loadWorkflowStatus()">Katılım ve durum bilgilerini getir</button>
        @if (workflowFailed) { <p role="alert">Görüşme durum bilgileri yüklenemedi.</p> }
        @if (workflowStatus; as state) {
          <p>Hasta katılım onayı: {{ state.patientConfirmedAtUtc ? (state.patientConfirmedAtUtc | date:'dd.MM.yyyy HH:mm') : 'Henüz kaydedilmemiş' }}</p>
          <p>Doktor katılım onayı: {{ state.doctorConfirmedAtUtc ? (state.doctorConfirmedAtUtc | date:'dd.MM.yyyy HH:mm') : 'Henüz kaydedilmemiş' }}</p>
          @if (state.startedAtUtc) { <p>Başlangıç: {{ state.startedAtUtc | date:'dd.MM.yyyy HH:mm' }}</p> }
          @if (state.endedAtUtc) { <p>Bitiş: {{ state.endedAtUtc | date:'dd.MM.yyyy HH:mm' }}</p> }
          @if (state.cancellationReason) { <p>İptal nedeni: {{ state.cancellationReason }}</p> }
        }
      </section>
      @if (auth.session()?.role === 'Doctor' && c.doctorId === auth.session()?.userId) {
        <app-consultation-readiness [consultationId]="c.id" [status]="c.status" />
      }
      @if (c.status === 1) {
        <app-consultation-video [consultationId]="c.id" />
      }
      <section>
        <h2>Hasta gündemi</h2>
        <app-search-box label="Gündemde ara" [(query)]="agendaQuery" [(page)]="agendaPage" [paginate]="true"
          [count]="(agenda | search:agendaQuery:['text', 'clinicianNote']).length" />
        @if (agendaFailed) { <p role="alert">Gündem yüklenemedi. <button type="button" (click)="loadAgenda()">Tekrar dene</button></p> }
        @if (auth.session()?.role === 'Patient' && (c.status === 0 || c.status === 1)) {
          <form class="form-card" #agendaForm="ngForm" (ngSubmit)="agendaForm.valid && saveAgenda()">
            <label>Gündem maddesi<textarea name="text" [(ngModel)]="agendaRequest.text" maxlength="500" required></textarea></label>
            <label>Kategori<select name="category" [(ngModel)]="agendaRequest.category">
              <option value="Question">Soru</option><option value="Symptom">Belirti</option><option value="Goal">Hedef</option>
            </select></label>
            <label>Öncelik<select name="priority" [(ngModel)]="agendaRequest.priority">
              <option value="Standard">Normal</option><option value="Important">Önemli</option>
            </select></label>
            <div class="toolbar">
              <button class="primary" type="submit" [disabled]="busy || agendaForm.invalid">{{ editingId ? 'Güncelle' : 'Ekle' }}</button>
              @if (editingId) { <button type="button" (click)="resetAgenda()">Vazgeç</button> }
            </div>
          </form>
        }
        @if (!agendaFailed && agenda.length === 0) { <p>Henüz gündem maddesi yok.</p> }
        @for (item of (agenda | search:agendaQuery:['text', 'clinicianNote'] | paginate:agendaPage); track item.id) {
          <article class="card list-item">
            <strong>{{ item.text }}</strong>
            <span>{{ categoryLabels[item.category] }} · {{ item.priority === 'Important' ? 'Önemli' : 'Normal' }} · {{ agendaStatusLabels[item.status] }}</span>
            @if (item.clinicianNote) { <span>Doktor notu: {{ item.clinicianNote }}</span> }
            @if (item.status === 'Open') {
              <div class="toolbar">
                @if (auth.session()?.role === 'Patient' && (c.status === 0 || c.status === 1)) {
                  <button type="button" (click)="editAgenda(item)" [disabled]="busy">Düzenle</button>
                  <button type="button" (click)="deleteAgenda(item)" [disabled]="busy">Sil</button>
                }
                @if (auth.session()?.role === 'Doctor') {
                  <button type="button" (click)="review(item, 'Discussed')" [disabled]="busy">Görüşüldü</button>
                  <button type="button" (click)="review(item, 'FollowUpNeeded')" [disabled]="busy">Takip gerekli</button>
                }
              </div>
            }
          </article>
        }
      </section>
      <section>
        <h2>Mesajlar</h2>
        <app-search-box label="Mesajlarda ara" [(query)]="messageQuery" [pageOnly]="true"
          [count]="(messages | search:messageQuery:['message']).length" />
        @if (connectionState === 'connecting') { <p>Canlı bağlantı kuruluyor…</p> }
        @if (connectionState === 'connected') { <p>Canlı mesajlaşma bağlı.</p> }
        @if (connectionState === 'disconnected') {
          <p role="status">Canlı bağlantı yok. Mesajları görmek için yenileyin; gönderilen mesajlar canlı iletilmez.</p>
          <button type="button" (click)="connectRealtime()">Canlı bağlantıyı tekrar dene</button>
        }
        <button type="button" (click)="loadMessages()">Mesajları yenile</button>
        @if (messagesFailed) { <p role="alert">Mesajlar yüklenemedi.</p> }
        @for (item of (messages | search:messageQuery:['message']); track item.id) {
          <article class="card list-item">
            <strong>{{ item.senderId === auth.session()?.userId ? 'Siz' : 'Diğer katılımcı' }}</strong>
            <span>{{ item.message }}</span><time>{{ item.sentAt | date:'dd.MM.yyyy HH:mm' }}</time>
            @if (item.senderId === auth.session()?.userId) {
              <div class="toolbar">
                <button type="button" [disabled]="busy" (click)="editMessage(item)">Düzenle</button>
                <button type="button" [disabled]="busy" (click)="deleteMessage(item)">Sil</button>
              </div>
            }
          </article>
        }
        <div class="toolbar">
          <button type="button" (click)="messagePage = messagePage - 1; loadMessages()" [disabled]="messagePage <= 1">Önceki</button>
          <span>Sayfa {{ messagePage }} · {{ messageTotal }} mesaj</span>
          <button type="button" (click)="messagePage = messagePage + 1; loadMessages()" [disabled]="messagePage * messagePageSize >= messageTotal">Sonraki</button>
        </div>
        <form class="form-card" #messageForm="ngForm" (ngSubmit)="messageForm.valid && send()">
          <label>Mesaj<textarea name="message" [(ngModel)]="message" required rows="3"></textarea></label>
          <button class="primary" type="submit" [disabled]="busy || messageForm.invalid">Gönder</button>
        </form>
      </section>
    }
  `
})
export class ConsultationDetailComponent implements OnInit, OnDestroy {
  readonly id: string;
  readonly statusLabels = ['Planlandı', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'];
  readonly categoryLabels = { Question: 'Soru', Symptom: 'Belirti', Goal: 'Hedef' };
  readonly agendaStatusLabels = { Open: 'Açık', Discussed: 'Görüşüldü', FollowUpNeeded: 'Takip gerekli' };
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

  ngOnDestroy(): void {
    this.destroyed = true;
    void this.realtime.disconnect().catch(() => console.error('Canlı bağlantı kapatılamadı.'));
  }

  connectRealtime(): void {
    if (this.connectionState !== 'disconnected') return;
    void this.realtime.connect(this.id,
      () => { if (!this.destroyed) this.loadMessages(); },
      state => { if (!this.destroyed) { this.connectionState = state; this.changeDetector.markForCheck(); } }
    ).catch(() => {
      if (!this.destroyed) this.toastr.error('Canlı mesaj bağlantısı kurulamadı.');
    });
  }

  loadConsultation(): void {
    this.workflowRevision++;
    this.workflowStatus = null;
    this.workflowFailed = false;
    this.failed = false;
    this.api.consultation(this.id).subscribe({
      next: value => { this.consultation = value; this.changeDetector.markForCheck(); },
      error: () => { this.failed = true; this.changeDetector.markForCheck(); }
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
    this.agendaFailed = false;
    this.api.agenda(this.id).subscribe({
      next: value => { this.agenda = value; this.changeDetector.markForCheck(); },
      error: () => { this.agendaFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  loadMessages(): void {
    this.messagesFailed = false;
    this.api.chatMessages(this.id, this.messagePage).subscribe({
      next: value => {
        this.messages = value.items; this.messageTotal = value.totalCount; this.messagePageSize = value.pageSize;
        this.changeDetector.markForCheck();
      },
      error: () => { this.messagesFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  confirmAttendance(): void {
    this.runAction(this.auth.session()?.role === 'Doctor' ? 'doctor-confirmation' : 'patient-confirmation');
  }
  start(): void { this.runAction('start'); }
  async complete(): Promise<void> {
    const result = await Swal.fire({ title: 'Görüşmeyi tamamla', input: 'textarea', inputLabel: 'Görüşme notu', showCancelButton: true, confirmButtonText: 'Tamamla', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed) this.runAction('complete', { notes: result.value || null });
  }
  async cancel(): Promise<void> {
    const result = await Swal.fire({ title: 'Görüşmeyi iptal et', input: 'textarea', inputLabel: 'İptal nedeni', showCancelButton: true, confirmButtonText: 'İptal et', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed) this.runAction('cancel', { reason: result.value || null });
  }
  async reschedule(): Promise<void> {
    const result = await Swal.fire({
      title: 'Görüşmeyi yeniden planla', input: 'datetime-local',
      inputLabel: 'Yeni tarih ve saat', showCancelButton: true,
      confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.busy) return;
    const date = new Date(result.value);
    if (!result.value || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      this.toastr.error('Gelecekte geçerli bir tarih ve saat seçin.');
      return;
    }
    this.busy = true;
    this.mutations.update('consultations', this.id, { scheduledAt: date.toISOString() }).subscribe({
      next: () => { this.busy = false; this.toastr.success('Görüşme yeniden planlandı.'); this.loadConsultation(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async deleteConsultation(): Promise<void> {
    const result = await Swal.fire({
      title: 'Görüşme kaydı silinsin mi?', text: 'Kayıt ve hatırlatmaları pasife alınır.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Kaydı sil', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.mutations.delete('consultations', this.id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Görüşme kaydı silindi.'); void this.router.navigate(['/consultations']); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async editMessage(item: ChatMessage): Promise<void> {
    const result = await Swal.fire({
      title: 'Mesajı düzenle', input: 'textarea', inputValue: item.message,
      showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.busy) return;
    const message = typeof result.value === 'string' ? result.value.trim() : '';
    if (!message) { this.toastr.error('Mesaj boş olamaz.'); return; }
    this.busy = true;
    this.mutations.update('chat-messages', item.id, { message }).subscribe({
      next: () => { this.busy = false; this.toastr.success('Mesaj güncellendi.'); this.loadMessages(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async deleteMessage(item: ChatMessage): Promise<void> {
    const result = await Swal.fire({
      title: 'Mesaj silinsin mi?', icon: 'warning', showCancelButton: true,
      confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.busy) return;
    this.busy = true;
    this.mutations.delete('chat-messages', item.id).subscribe({
      next: () => { this.busy = false; this.toastr.success('Mesaj silindi.'); this.loadMessages(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  private runAction(action: 'patient-confirmation' | 'doctor-confirmation' | 'start' | 'complete' | 'cancel', body: { notes?: string | null; reason?: string | null } = {}): void {
    this.busy = true;
    this.api.consultationAction(this.id, action, body).subscribe({
      next: () => { this.busy = false; this.toastr.success('Görüşme güncellendi.'); this.loadConsultation(); },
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
    const result = await Swal.fire({ title: 'Gündem maddesi silinsin mi?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Sil', cancelButtonText: 'Vazgeç' });
    if (!result.isConfirmed) return;
    this.busy = true;
    this.api.deleteAgenda(this.id, item.id).subscribe({
      next: () => { this.busy = false; if (this.editingId === item.id) this.resetAgenda(); this.loadAgenda(); },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
  async review(item: AgendaItem, status: 'Discussed' | 'FollowUpNeeded'): Promise<void> {
    const result = await Swal.fire({ title: 'Gündem değerlendirmesi', input: 'textarea', inputLabel: 'Doktor notu (isteğe bağlı)', inputAttributes: { maxlength: '1000' }, showCancelButton: true, confirmButtonText: 'Kaydet', cancelButtonText: 'Vazgeç' });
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
        this.loadMessages();
        this.changeDetector.markForCheck();
      }).catch(() => {
        if (this.destroyed) return;
        this.busy = false;
        this.toastr.error('Mesaj gönderimi doğrulanamadı. Tekrar göndermeden önce mesajları yenileyin.');
        this.changeDetector.markForCheck();
      });
      return;
    }
    this.api.sendMessage(this.id, message).subscribe({
      next: () => {
        this.busy = false; this.message = '';
        this.messagePage = Math.floor(this.messageTotal / this.messagePageSize) + 1;
        this.loadMessages();
      },
      error: () => { this.busy = false; this.changeDetector.markForCheck(); }
    });
  }
}

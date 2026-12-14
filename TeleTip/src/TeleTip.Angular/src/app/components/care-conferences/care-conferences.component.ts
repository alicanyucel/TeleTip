import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { Patient } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { CareConference, CareConferenceDetails, CareConferenceService } from '../../services/care-conference.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-care-conferences',
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Bakım toplantıları</h1>
    <p>Bu ekran toplantı kayıtlarını yönetir; görüntülü görüşme veya bildirim teslimini garanti etmez.</p>
    <app-search-box label="Toplantılarda ara" [(query)]="conferenceQuery" [(page)]="conferencePage" [paginate]="true"
      [count]="(conferences | search:conferenceQuery:['title', 'id']).length" />
    <button type="button" [disabled]="loading || detailLoading || busy" (click)="loadList()">Listeyi yenile</button>
    @if (loading) { <p>Toplantılar yükleniyor…</p> }
    @if (listFailed) { <p role="alert">Toplantılar yüklenemedi.</p> }
    @if (!loading && !listFailed && conferences.length === 0) { <p>Erişilebilir toplantı bulunamadı.</p> }
    @for (item of (conferences | search:conferenceQuery:['title', 'id'] | paginate:conferencePage); track item.id) {
      <article class="card list-item">
        <strong>{{ item.title }}</strong>
        <span>{{ item.scheduledAt | date:'dd.MM.yyyy HH:mm' }} · {{ conferenceStatus(item.status) }}</span>
        <button type="button" [disabled]="busy || detailLoading" (click)="open(item.id)">Ayrıntılar</button>
      </article>
    }
    @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
      <section class="form-card">
        <h2>Toplantı kaydı oluştur</h2>
        @if (patientsFailed) { <p role="alert">Hasta listesi yüklenemedi. <button type="button" (click)="loadPatients()">Tekrar dene</button></p> }
        <form #createForm="ngForm" (ngSubmit)="createForm.valid && create()">
          <label>Hasta<select name="patient" [(ngModel)]="patientId" required>
            <option value="">Hasta seçin</option>
            @for (patient of patients; track patient.id) { <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option> }
          </select></label>
          <label>Başlık<input name="title" [(ngModel)]="title" maxlength="200" required></label>
          <label>Tarih ve saat<input type="datetime-local" name="scheduledAt" [(ngModel)]="scheduledAt" required></label>
          <button type="submit" [disabled]="busy || loading || detailLoading || createForm.invalid || listFailed || listUncertain">Kaydet</button>
        </form>
      </section>
      <section class="form-card">
        <h2>Doktor davetini kabul et</h2>
        <p>Bekleyen davetler listede görünmez; size güvenli şekilde iletilen toplantı numarasını girin.</p>
        <label>Toplantı numarası<input name="invitationId" [(ngModel)]="invitationId"></label>
        <button type="button" [disabled]="busy || loading || detailLoading || listUncertain || !invitationId.trim()" (click)="accept()">Daveti kabul et</button>
      </section>
    }
    @if (listUncertain) { <p role="alert">İşlem sonucu doğrulanamadı. Tekrar denemeden önce listeyi yenileyip durumu kontrol edin.</p> }
    @if (detailLoading) { <p>Toplantı ayrıntıları yükleniyor…</p> }
    @if (detailFailed) { <p role="alert">Ayrıntılar yüklenemedi; erişim kaldırılmış olabilir.</p> }
    @if (details; as data) {
      <section>
        <h2>{{ data.conference.title }}</h2>
        <p>Toplantı numarası: {{ data.conference.id }} · {{ conferenceStatus(data.conference.status) }}</p>
        <p>Hasta paylaşım izni: {{ hasConsent(data.conference) ? 'Açık' : 'Kapalı' }}</p>
        @if (auth.session()?.role === 'Patient') {
          <button type="button" [disabled]="busy || detailUncertain" (click)="changeConsent(!hasConsent(data.conference))">
            {{ hasConsent(data.conference) ? 'Paylaşım iznini geri çek' : 'Paylaşım izni ver' }}
          </button>
        }
        @if (isCreator(data.conference)) {
          <div class="toolbar">
            @if (data.conference.status === 0) { <button type="button" [disabled]="busy || detailUncertain" (click)="setStatus(1)">Başlat</button> }
            @if (data.conference.status === 1) { <button type="button" [disabled]="busy || detailUncertain" (click)="setStatus(2)">Tamamla</button> }
            @if (data.conference.status < 2) { <button type="button" [disabled]="busy || detailUncertain" (click)="setStatus(3)">İptal et</button> }
          </div>
          <form class="form-card" #inviteForm="ngForm" (ngSubmit)="inviteForm.valid && invite()">
            <label>Davet edilecek doktor numarası<input name="doctorId" [(ngModel)]="doctorId" required></label>
            <p>Davet için hastanın açık paylaşım izni ve doktorun hasta erişimi gerekir.</p>
            <button type="submit" [disabled]="busy || detailUncertain || !hasConsent(data.conference) || inviteForm.invalid">Doktor davet et</button>
          </form>
        }
        <button type="button" [disabled]="busy || detailLoading" (click)="open(data.conference.id)">Ayrıntıları yenile</button>
        @if (detailUncertain) { <p role="alert">İşlem sonucu doğrulanamadı. Tekrar denemeden önce ayrıntıları yenileyip kontrol edin.</p> }
        <h3>Katılımcılar</h3>
        <app-search-box label="Katılımcılarda ara" [(query)]="participantQuery" [(page)]="participantPage" [paginate]="true"
          [count]="(data.participants | search:participantQuery:['doctorId']).length" />
        @if (data.participants.length === 0) { <p>Ek katılımcı yok.</p> }
        @for (participant of (data.participants | search:participantQuery:['doctorId'] | paginate:participantPage); track participant.id) {
          <p>Doktor: {{ participant.doctorId }} · {{ participantStatus(participant.status) }}</p>
        }
        <h3>Notlar</h3>
        <app-search-box label="Notlarda ara" [(query)]="noteQuery" [(page)]="notePage" [paginate]="true"
          [count]="(data.notes | search:noteQuery:['content']).length" />
        @for (item of (data.notes | search:noteQuery:['content'] | paginate:notePage); track item.id) { <p>{{ item.content }} · {{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</p> }
        <form #noteForm="ngForm" (ngSubmit)="noteForm.valid && addNote()">
          <label>Not<textarea name="note" [(ngModel)]="note" maxlength="4000" required></textarea></label>
          <button type="submit" [disabled]="busy || detailUncertain || noteForm.invalid">Not ekle</button>
        </form>
        <h3>Kararlar</h3>
        <app-search-box label="Kararlarda ara" [(query)]="decisionQuery" [(page)]="decisionPage" [paginate]="true"
          [count]="(data.decisions | search:decisionQuery:['decision']).length" />
        @for (item of (data.decisions | search:decisionQuery:['decision'] | paginate:decisionPage); track item.id) { <p>{{ item.decision }} · {{ item.createdAt | date:'dd.MM.yyyy HH:mm' }}</p> }
        @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
          <form #decisionForm="ngForm" (ngSubmit)="decisionForm.valid && addDecision()">
            <label>Karar<textarea name="decision" [(ngModel)]="decision" maxlength="4000" required></textarea></label>
            <button type="submit" [disabled]="busy || detailUncertain || decisionForm.invalid">Karar ekle</button>
          </form>
        }
        <h3>Takip görevleri</h3>
        <app-search-box label="Görevlerde ara" [(query)]="taskQuery" [(page)]="taskPage" [paginate]="true"
          [count]="(data.actionItems | search:taskQuery:['description', 'assignedDoctorId']).length" />
        @for (item of (data.actionItems | search:taskQuery:['description', 'assignedDoctorId'] | paginate:taskPage); track item.id) {
          <p>{{ item.description }} · Doktor: {{ item.assignedDoctorId }} · {{ taskStatus(item.status) }}
            @if (item.dueAt) { · Son tarih: {{ item.dueAt | date:'dd.MM.yyyy HH:mm' }} }
          </p>
          @if (canManageTask(item) && item.status < 2) {
            <div class="toolbar">
              @if (item.status === 0) { <button type="button" [disabled]="busy || detailUncertain" (click)="setTaskStatus(item.id, 1)">Görevi başlat</button> }
              <button type="button" [disabled]="busy || detailUncertain" (click)="setTaskStatus(item.id, 2)">Görevi tamamla</button>
              <button type="button" [disabled]="busy || detailUncertain" (click)="setTaskStatus(item.id, 3)">Görevi iptal et</button>
            </div>
          }
        }
        @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
          <form class="form-card" #taskForm="ngForm" (ngSubmit)="taskForm.valid && addTask()">
            <label>Atanan doktor numarası<input name="assignedDoctorId" [(ngModel)]="assignedDoctorId" required></label>
            <label>Görev<textarea name="task" [(ngModel)]="task" maxlength="1000" required></textarea></label>
            <label>Son tarih (isteğe bağlı)<input type="datetime-local" name="dueAt" [(ngModel)]="dueAt"></label>
            <button type="submit" [disabled]="busy || detailUncertain || taskForm.invalid">Görev ekle</button>
          </form>
        }
        @if (data.conference.aiSummary) {
          <h3>Yapay zekâ özeti</h3>
          <p>Bu bir taslaktır; klinik karar yerine geçmez.</p><p>{{ data.conference.aiSummary }}</p>
        }
        @if (auth.session()?.role === 'Doctor' || auth.session()?.role === 'Admin') {
          <button type="button" [disabled]="busy || detailUncertain" (click)="generateSummary()">Yapay zekâ özeti oluştur</button>
          <p>Özet oluşturma sağlık verilerini yapılandırılmış yapay zekâ servisine gönderebilir. Gerekli izinleri önceden doğrulayın.</p>
        }
      </section>
    }
  `
})
export class CareConferencesComponent implements OnInit {
  conferences: CareConference[] = [];
  conferenceQuery = '';
  conferencePage = 1;
  participantQuery = '';
  participantPage = 1;
  noteQuery = '';
  notePage = 1;
  decisionQuery = '';
  decisionPage = 1;
  taskQuery = '';
  taskPage = 1;
  patients: Patient[] = [];
  details: CareConferenceDetails | null = null;
  loading = false;
  detailLoading = false;
  busy = false;
  listFailed = false;
  patientsFailed = false;
  detailFailed = false;
  listUncertain = false;
  detailUncertain = false;
  patientId = '';
  title = '';
  scheduledAt = '';
  invitationId = '';
  doctorId = '';
  note = '';
  decision = '';
  assignedDoctorId = '';
  task = '';
  dueAt = '';
  private openId = '';

  constructor(public readonly auth: AuthService, private readonly api: CareConferenceService,
    private readonly telecare: TelecareService, private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadList();
    const role = this.auth.session()?.role;
    if (role === 'Doctor' || role === 'Admin') this.loadPatients();
  }
  conferenceStatus(status: number): string { return ['Planlandı', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'][status] ?? `Bilinmeyen: ${status}`; }
  participantStatus(status: number): string { return ['Davet edildi', 'Kabul etti', 'İptal edildi'][status] ?? `Bilinmeyen: ${status}`; }
  taskStatus(status: number): string { return ['Açık', 'Devam ediyor', 'Tamamlandı', 'İptal edildi'][status] ?? `Bilinmeyen: ${status}`; }
  isCreator(item: CareConference): boolean {
    const user = this.auth.session();
    return user?.role === 'Admin' || (user?.role === 'Doctor' && item.createdByDoctorId === user.userId);
  }
  canManageTask(item: CareConferenceDetails['actionItems'][number]): boolean {
    const user = this.auth.session();
    return user?.role === 'Admin' || (user?.role === 'Doctor' && (item.createdByDoctorId === user.userId || item.assignedDoctorId === user.userId));
  }
  hasConsent(item: CareConference): boolean {
    return !!item.patientSharingConsentAtUtc &&
      (!item.patientSharingRevokedAtUtc || new Date(item.patientSharingConsentAtUtc).getTime() > new Date(item.patientSharingRevokedAtUtc).getTime());
  }
  loadList(): void {
    if (this.loading || this.detailLoading || this.busy) return;
    this.loading = true; this.listFailed = false; this.conferences = []; this.details = null; this.openId = '';
    this.api.list().subscribe({
      next: items => {
        this.conferences = items; this.loading = false; this.listUncertain = false;
        this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; this.listFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  loadPatients(): void {
    this.patientsFailed = false;
    this.telecare.patients().subscribe({
      next: items => { this.patients = items; this.changeDetector.markForCheck(); },
      error: () => { this.patients = []; this.patientsFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  open(id: string): void {
    if (this.busy || this.loading || this.detailLoading) return;
    if (this.openId !== id) {
      this.doctorId = ''; this.note = ''; this.decision = ''; this.assignedDoctorId = ''; this.task = ''; this.dueAt = '';
      this.participantQuery = ''; this.noteQuery = ''; this.decisionQuery = ''; this.taskQuery = '';
      this.participantPage = 1; this.notePage = 1; this.decisionPage = 1; this.taskPage = 1;
      this.openId = id;
    }
    this.details = null; this.detailLoading = true; this.detailFailed = false;
    this.api.details(id).subscribe({
      next: value => {
        this.details = value; this.detailLoading = false; this.detailUncertain = false;
        this.conferences = this.conferences.map(item => item.id === id ? value.conference : item);
        this.changeDetector.markForCheck();
      },
      error: () => { this.detailLoading = false; this.detailFailed = true; this.changeDetector.markForCheck(); }
    });
  }
  create(): void {
    const title = this.title.trim(), date = new Date(this.scheduledAt);
    if (!this.patientId || !title || title.length > 200 || !Number.isFinite(date.getTime())) {
      this.toastr.error('Hasta, başlık ve geçerli tarih girin.'); return;
    }
    if (this.busy || this.loading || this.detailLoading || this.listUncertain) return;
    this.busy = true;
    this.api.create(this.patientId, title, date.toISOString()).subscribe({
      next: () => { this.busy = false; this.title = ''; this.toastr.success('Toplantı kaydı oluşturuldu.'); this.loadList(); },
      error: () => { this.busy = false; this.listUncertain = true; this.changeDetector.markForCheck(); }
    });
  }
  accept(): void {
    const id = this.invitationId.trim();
    if (!id || this.busy || this.loading || this.detailLoading || this.listUncertain) return;
    this.busy = true;
    this.api.accept(id).subscribe({
      next: () => { this.busy = false; this.invitationId = ''; this.toastr.success('Davet kabul edildi.'); this.loadList(); },
      error: () => { this.busy = false; this.listUncertain = true; this.changeDetector.markForCheck(); }
    });
  }
  async changeConsent(consented: boolean): Promise<void> {
    const id = this.details?.conference.id;
    if (!id || this.busy || this.detailUncertain) return;
    const result = await Swal.fire({
      title: consented ? 'Paylaşım izni verilsin mi?' : 'Paylaşım izni geri çekilsin mi?',
      text: consented
        ? 'Bu izin, yetkili ek doktorların davet edilip kabul ettikten sonra toplantı bilgilerine erişmesine olanak tanır.'
        : 'Ek doktorların erişimi kaldırılır. İzin yeniden verilirse yeniden davet edilmeleri gerekir.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç'
    });
    if (result.isConfirmed && this.details?.conference.id === id) this.run(this.api.consent(id, consented), 'Paylaşım tercihi kaydedildi.');
  }
  async setStatus(status: 1 | 2 | 3): Promise<void> {
    const id = this.details?.conference.id;
    if (!id || this.busy || this.detailUncertain) return;
    const result = await Swal.fire({ title: 'Toplantı durumu değiştirilsin mi?', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed && this.details?.conference.id === id) this.run(this.api.status(id, status), 'Toplantı durumu kaydedildi.');
  }
  invite(): void {
    const id = this.details?.conference.id, doctorId = this.doctorId.trim();
    if (!id || !doctorId) { this.toastr.error('Doktor numarası girin.'); return; }
    this.run(this.api.invite(id, doctorId), 'Davet kaydedildi.', () => { this.doctorId = ''; });
  }
  addNote(): void {
    const id = this.details?.conference.id, content = this.note.trim();
    if (!id || !content || content.length > 4000) { this.toastr.error('Geçerli bir not girin.'); return; }
    this.run(this.api.addNote(id, content), 'Not kaydedildi.', () => { this.note = ''; });
  }
  addDecision(): void {
    const id = this.details?.conference.id, decision = this.decision.trim();
    if (!id || !decision || decision.length > 4000) { this.toastr.error('Geçerli bir karar girin.'); return; }
    this.run(this.api.addDecision(id, decision), 'Karar kaydedildi.', () => { this.decision = ''; });
  }
  addTask(): void {
    const id = this.details?.conference.id, description = this.task.trim(), assignedDoctorId = this.assignedDoctorId.trim();
    const date = this.dueAt ? new Date(this.dueAt) : null;
    if (!id || !description || description.length > 1000 || !assignedDoctorId || (date && !Number.isFinite(date.getTime()))) {
      this.toastr.error('Doktor, görev ve geçerli bir son tarih girin.'); return;
    }
    this.run(this.api.addActionItem(id, assignedDoctorId, description, date ? date.toISOString() : null), 'Görev kaydedildi.',
      () => { this.task = ''; this.dueAt = ''; });
  }
  async setTaskStatus(taskId: string, status: 1 | 2 | 3): Promise<void> {
    const id = this.details?.conference.id;
    if (!id || this.busy || this.detailUncertain) return;
    const result = await Swal.fire({ title: 'Görev durumu değiştirilsin mi?', icon: 'warning',
      showCancelButton: true, confirmButtonText: 'Onayla', cancelButtonText: 'Vazgeç' });
    if (result.isConfirmed && this.details?.conference.id === id) {
      this.run(this.api.updateActionItemStatus(taskId, status), 'Görev durumu kaydedildi.');
    }
  }
  async generateSummary(): Promise<void> {
    const id = this.details?.conference.id;
    if (!id || this.busy || this.detailUncertain) return;
    const result = await Swal.fire({
      title: 'Yapay zekâ özeti oluşturulsun mu?',
      text: 'Toplantı notları, kararlar, görevler ve hastanın son ölçümleri yapılandırılmış yapay zekâ servisine gönderilebilir. Gerekli izinleri doğrulayın. Özet taslaktır, klinik karar değildir.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Özet oluştur', cancelButtonText: 'Vazgeç'
    });
    if (result.isConfirmed && this.details?.conference.id === id) this.run(this.api.generateAiSummary(id), 'Yapay zekâ taslağı kaydedildi.');
  }
  private run(request: Observable<unknown>, message: string, onSuccess?: () => void): void {
    const id = this.details?.conference.id;
    if (!id || this.busy || this.detailUncertain) return;
    this.busy = true;
    request.subscribe({
      next: () => {
        this.busy = false; onSuccess?.(); this.toastr.success(message);
        this.open(id);
      },
      error: () => { this.busy = false; this.detailUncertain = true; this.changeDetector.markForCheck(); }
    });
  }
}

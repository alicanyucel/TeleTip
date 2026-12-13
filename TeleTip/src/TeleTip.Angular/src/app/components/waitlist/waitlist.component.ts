import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Observable } from 'rxjs';
import { Doctor, WaitlistEntry } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';
import { SearchPipe } from '../../pipe/search.pipe';
import { PaginatePipe } from '../../pipe/paginate.pipe';
import { SearchBoxComponent } from '../search-box/search-box.component';

@Component({
  selector: 'app-waitlist',
  imports: [DatePipe, FormsModule, RouterLink, SearchPipe, PaginatePipe, SearchBoxComponent],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Görüşme bekleme listesi</h1>
    @if (auth.session()?.role === 'Patient') {
      <section class="form-card">
        <h2>Bekleme listesine katıl</h2>
        @if (doctorsFailed) {
          <p role="alert">Doktorlar yüklenemedi. <button type="button" (click)="loadDoctors()">Tekrar dene</button></p>
        }
        <form #joinForm="ngForm" (ngSubmit)="joinForm.valid && join()">
          <label>Doktor
            <select name="doctor" [(ngModel)]="doctorId" required>
              <option value="">Doktor seçin</option>
              @for (doctor of doctors; track doctor.id) {
                <option [value]="doctor.id">{{ doctor.firstName }} {{ doctor.lastName }} · {{ doctor.specialization }}</option>
              }
            </select>
          </label>
          <label>Uygunluk başlangıcı<input type="datetime-local" name="from" [(ngModel)]="availableFrom" required></label>
          <label>Uygunluk bitişi<input type="datetime-local" name="until" [(ngModel)]="availableUntil" required></label>
          <button type="submit" class="primary" [disabled]="joinForm.invalid || saving || doctorsFailed">Listeye katıl</button>
        </form>
      </section>
    }
    @if (loading) { <p>Liste yükleniyor…</p> }
    <app-search-box [(query)]="query" [(page)]="searchPage" [paginate]="true" [count]="(entries | search:query:['patientId', 'doctorId']).length" />
    @if (failed) { <p role="alert">Liste yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (!loading && !failed && entries.length === 0) { <p>Bekleme listesinde kayıt bulunmuyor.</p> }
    @for (entry of (entries | search:query:['patientId', 'doctorId'] | paginate:searchPage); track entry.id) {
      <article class="card">
        <p>{{ auth.session()?.role === 'Patient' ? 'Doktor' : 'Hasta' }}: {{ auth.session()?.role === 'Patient' ? entry.doctorId : entry.patientId }}</p>
        <p>Uygunluk: {{ entry.availableFromUtc | date:'dd.MM.yyyy HH:mm' }} – {{ entry.availableUntilUtc | date:'dd.MM.yyyy HH:mm' }}</p>
        <p>Durum: {{ statusLabel(entry.status) }}</p>
        @if (entry.offeredScheduledAtUtc && entry.status === 1) {
          <p>Teklif: {{ entry.offeredScheduledAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
          <p>Teklifin son geçerlilik zamanı: {{ entry.offerExpiresAtUtc | date:'dd.MM.yyyy HH:mm' }}</p>
        }
        @if (auth.session()?.role === 'Patient' && entry.status === 1) {
          <button type="button" [disabled]="saving" (click)="accept(entry.id)">Teklifi kabul et</button>
        }
        @if (auth.session()?.role === 'Patient' && (entry.status === 0 || entry.status === 1)) {
          <button type="button" [disabled]="saving" (click)="cancel(entry.id)">Kaydı iptal et</button>
        }
        @if (auth.session()?.role === 'Doctor' && canOffer(entry)) {
          <form #offerForm="ngForm" (ngSubmit)="offerForm.valid && offer(entry.id, offerTime.value)">
            <label>Teklif edilecek tarih ve saat<input #offerTime type="datetime-local" name="offerTime" ngModel required></label>
            <button type="submit" [disabled]="offerForm.invalid || saving">Saat teklif et</button>
          </form>
        }
      </article>
    }
  `
})
export class WaitlistComponent implements OnInit {
  entries: WaitlistEntry[] = [];
  query = '';
  searchPage = 1;
  doctors: Doctor[] = [];
  doctorId = '';
  availableFrom = '';
  availableUntil = '';
  loading = false;
  failed = false;
  doctorsFailed = false;
  saving = false;

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.load();
    if (this.auth.session()?.role === 'Patient') this.loadDoctors();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.waitlist().subscribe({
      next: entries => { this.entries = entries; this.loading = false; this.changeDetector.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
    });
  }

  loadDoctors(): void {
    this.doctorsFailed = false;
    this.api.doctors().subscribe({
      next: doctors => { this.doctors = doctors; this.changeDetector.markForCheck(); },
      error: () => { this.doctorsFailed = true; this.changeDetector.markForCheck(); }
    });
  }

  join(): void {
    const from = new Date(this.availableFrom);
    const until = new Date(this.availableUntil);
    if (!this.doctorId || !Number.isFinite(from.getTime()) || !Number.isFinite(until.getTime()) ||
        from.getTime() <= Date.now() || until.getTime() <= from.getTime()) {
      this.toastr.error('Gelecekte başlayan geçerli bir uygunluk aralığı ve doktor seçin.');
      return;
    }
    this.mutate(this.api.joinWaitlist({
      doctorId: this.doctorId, availableFrom: from.toISOString(), availableUntil: until.toISOString()
    }), 'Bekleme listesine katıldınız.');
  }

  offer(id: string, value: string): void {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) {
      this.toastr.error('Geçerli bir tarih ve saat seçin.');
      return;
    }
    this.mutate(this.api.offerWaitlistSlot(id, date.toISOString()), 'Saat teklifi gönderildi.');
  }

  accept(id: string): void {
    this.mutate(this.api.acceptWaitlistOffer(id), 'Teklif kabul edildi ve görüşme oluşturuldu.');
  }

  cancel(id: string): void {
    this.mutate(this.api.cancelWaitlistEntry(id), 'Bekleme listesi kaydı iptal edildi.');
  }

  statusLabel(status: number): string {
    return ['Bekliyor', 'Teklif edildi', 'Kabul edildi', 'İptal edildi'][status] ?? `Bilinmeyen durum: ${status}`;
  }

  canOffer(entry: WaitlistEntry): boolean {
    return entry.status === 0 || (entry.status === 1 && !!entry.offerExpiresAtUtc &&
      new Date(entry.offerExpiresAtUtc).getTime() <= Date.now());
  }

  private mutate(request: Observable<unknown>, message: string): void {
    if (this.saving) return;
    this.saving = true;
    request.subscribe({
      next: () => { this.saving = false; this.toastr.success(message); this.load(); this.changeDetector.markForCheck(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Doctor, Patient } from '../../models/telecare.model';
import { AuthService } from '../../services/auth.service';
import { TelecareService } from '../../services/telecare.service';

@Component({
  selector: 'app-consultation-create',
  imports: [TranslatePipe, FormsModule, RouterLink],
  template: `
    <a routerLink="/consultations">{{ '← Görüşmeler' | t }}</a>
    <section class="form-card">
      <h1>{{ 'Görüşme planla' | t }}</h1>
      @if (failed) { <p role="alert">{{ 'Seçim listesi yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
      @if (loading) { <p>{{ 'Seçimler yükleniyor…' | t }}</p> }
      @if (!loading && !failed) {
        <form #form="ngForm" (ngSubmit)="form.valid && submit()">
          @if (auth.session()?.role === 'Patient') {
            <label>{{ 'Doktor' | t }}<select name="doctor" [(ngModel)]="doctorId" required>
              <option value="">{{ 'Doktor seçin' | t }}</option>
              @for (doctor of doctors; track doctor.id) {
                <option [value]="doctor.id">{{ doctor.firstName }} {{ doctor.lastName }} · {{ doctor.specialization }}</option>
              }
            </select></label>
          } @else {
            <label>{{ 'Hasta' | t }}<select name="patient" [(ngModel)]="patientId" required>
              <option value="">{{ 'Hasta seçin' | t }}</option>
              @for (patient of patients; track patient.id) {
                <option [value]="patient.id">{{ patient.firstName }} {{ patient.lastName }}</option>
              }
            </select></label>
          }
          <label>{{ 'Tarih ve saat' | t }}<input type="datetime-local" name="scheduledAt" [(ngModel)]="scheduledAt" required></label>
          <button type="submit" class="primary" [disabled]="form.invalid || saving">{{ 'Görüşmeyi planla' | t }}</button>
        </form>
      }
    </section>
  `
})
export class ConsultationCreateComponent implements OnInit {
  private readonly language = inject(LanguageService);
  doctors: Doctor[] = [];
  patients: Patient[] = [];
  doctorId = '';
  patientId = '';
  scheduledAt = '';
  loading = false;
  saving = false;
  failed = false;

  constructor(
    public readonly auth: AuthService,
    private readonly api: TelecareService,
    private readonly router: Router,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const user = this.auth.session();
    if (user?.role === 'Patient') this.patientId = user.userId;
    if (user?.role === 'Doctor') this.doctorId = user.userId;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.failed = false;
    if (this.auth.session()?.role === 'Patient') {
      this.api.doctors().subscribe({
        next: items => { this.doctors = items; this.loading = false; this.changeDetector.markForCheck(); },
        error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
      });
    } else {
      this.api.patients().subscribe({
        next: items => { this.patients = items; this.loading = false; this.changeDetector.markForCheck(); },
        error: () => { this.failed = true; this.loading = false; this.changeDetector.markForCheck(); }
      });
    }
  }

  submit(): void {
    if (this.saving || !this.patientId || !this.doctorId || !this.scheduledAt) return;
    const date = new Date(this.scheduledAt);
    if (Number.isNaN(date.getTime())) {
      this.toastr.error(this.language.translate('Geçerli bir tarih ve saat seçin.'));
      return;
    }
    this.saving = true;
    this.api.createConsultation({ patientId: this.patientId, doctorId: this.doctorId, scheduledAt: date.toISOString() }).subscribe({
      next: () => { this.saving = false; this.toastr.success(this.language.translate('Görüşme planlandı.')); void this.router.navigate(['/consultations']); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

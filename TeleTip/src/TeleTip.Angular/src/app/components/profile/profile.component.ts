import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { DoctorProfile, PatientProfile, TelecareMutationsService } from '../../services/telecare-mutations.service';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink],
  template: `
    <a routerLink="/dashboard">← Genel bakış</a>
    <h1>Profilim</h1>
    <p>Profil iletişim bilgilerini değiştirmek giriş e-postanızı değiştirmez.</p>
    @if (loading) { <p>Profil yükleniyor…</p> }
    @if (deactivated) {
      <section class="card" style="max-width:560px;display:grid;gap:.85rem">
        <strong>Profiliniz şu an pasif durumda</strong>
        <p class="muted" style="margin:0">Daha önce profilinizi pasife aldığınız için bilgileriniz gizlendi. Dilerseniz tek tıkla yeniden aktifleştirebilirsiniz.</p>
        <button type="button" class="primary" [disabled]="saving" (click)="reactivate()">
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> {{ saving ? 'Aktifleştiriliyor…' : 'Profili Tekrar Aktifleştir' }}
        </button>
      </section>
    }
    @if (failed) { <p role="alert">Profil yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
    @if (patient; as profile) {
      <form class="form-card" #patientForm="ngForm" (ngSubmit)="patientForm.valid && savePatient(profile)">
        <label>Ad<input name="firstName" [(ngModel)]="profile.firstName" required></label>
        <label>Soyad<input name="lastName" [(ngModel)]="profile.lastName" required></label>
        <label>Doğum tarihi<input type="date" name="dateOfBirth" [(ngModel)]="profile.dateOfBirth" required></label>
        <label>Telefon<input name="phoneNumber" [(ngModel)]="profile.phoneNumber"></label>
        <label>İletişim e-postası<input type="email" name="email" [(ngModel)]="profile.email" email></label>
        <button type="submit" class="primary" [disabled]="patientForm.invalid || saving">Kaydet</button>
      </form>
    }
    @if (doctor; as profile) {
      <form class="form-card" #doctorForm="ngForm" (ngSubmit)="doctorForm.valid && saveDoctor(profile)">
        <label>Ad<input name="firstName" [(ngModel)]="profile.firstName" required></label>
        <label>Soyad<input name="lastName" [(ngModel)]="profile.lastName" required></label>
        <label>Uzmanlık<input name="specialization" [(ngModel)]="profile.specialization" required></label>
        <label>Diploma numarası<input name="licenseNumber" [(ngModel)]="profile.licenseNumber" required></label>
        <label>Telefon<input name="phoneNumber" [(ngModel)]="profile.phoneNumber"></label>
        <label>İletişim e-postası<input type="email" name="email" [(ngModel)]="profile.email" email></label>
        <button type="submit" class="primary" [disabled]="doctorForm.invalid || saving">Kaydet</button>
      </form>
    }
    @if (patient || doctor) {
      <button type="button" [disabled]="saving" (click)="deactivate()">Profili pasife al</button>
      <p>Bu işlem yalnızca profili pasife alır; giriş hesabını silmez.</p>
    }
  `
})
export class ProfileComponent implements OnInit {
  patient: PatientProfile | null = null;
  doctor: DoctorProfile | null = null;
  loading = false;
  failed = false;
  deactivated = false;
  saving = false;

  constructor(
    private readonly auth: AuthService,
    private readonly api: TelecareMutationsService,
    private readonly toastr: ToastrService,
    private readonly router: Router,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void { this.load(); }
  load(): void {
    const user = this.auth.session();
    if (!user || (user.role !== 'Patient' && user.role !== 'Doctor' && user.role !== 'Admin')) {
      this.failed = true;
      return;
    }
    this.loading = true; this.failed = false; this.deactivated = false; this.patient = null; this.doctor = null;
    if (user.role === 'Patient') {
      this.api.patientProfile(user.userId).subscribe({
        next: value => { this.patient = value; this.loading = false; this.changeDetector.markForCheck(); },
        error: err => {
          this.loading = false;
          if (err instanceof HttpErrorResponse && err.status === 404) this.deactivated = true;
          else this.failed = true;
          this.changeDetector.markForCheck();
        }
      });
    } else {
      this.api.doctorProfile(user.userId).subscribe({
        next: value => { this.doctor = value; this.loading = false; this.changeDetector.markForCheck(); },
        error: err => {
          this.loading = false;
          if (err instanceof HttpErrorResponse && err.status === 404) this.deactivated = true;
          else this.failed = true;
          this.changeDetector.markForCheck();
        }
      });
    }
  }
  reactivate(): void {
    const user = this.auth.session();
    if (!user || this.saving) return;
    this.saving = true;
    this.api.reactivate(user.role === 'Patient' ? 'patients' : 'doctors', user.userId).subscribe({
      next: () => { this.saving = false; this.toastr.success('Profiliniz tekrar aktifleştirildi.'); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  savePatient(profile: PatientProfile): void {
    if (this.saving) return;
    const { firstName, lastName, dateOfBirth, phoneNumber, email } = profile;
    this.saving = true;
    this.api.update('patients', profile.id, { firstName, lastName, dateOfBirth, phoneNumber: phoneNumber || null, email: email || null }).subscribe({
      next: () => { this.saving = false; this.toastr.success('Profil güncellendi.'); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  saveDoctor(profile: DoctorProfile): void {
    if (this.saving) return;
    const { firstName, lastName, specialization, licenseNumber, phoneNumber, email } = profile;
    this.saving = true;
    this.api.update('doctors', profile.id, { firstName, lastName, specialization, licenseNumber, phoneNumber: phoneNumber || null, email: email || null }).subscribe({
      next: () => { this.saving = false; this.toastr.success('Profil güncellendi.'); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  async deactivate(): Promise<void> {
    const user = this.auth.session();
    if (!user || (user.role !== 'Patient' && user.role !== 'Doctor' && user.role !== 'Admin')) return;
    const result = await Swal.fire({
      title: 'Profil pasife alınsın mı?',
      text: 'Profil pasife alınır; giriş hesabı silinmez. İşlemden sonra oturum kapatılır.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Profili pasife al', cancelButtonText: 'Vazgeç'
    });
    if (!result.isConfirmed || this.saving) return;
    this.saving = true;
    this.api.delete(user.role === 'Patient' ? 'patients' : 'doctors', user.userId).subscribe({
      next: () => { this.saving = false; this.auth.logout(); this.toastr.success('Profil pasife alındı.'); void this.router.navigate(['/login']); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

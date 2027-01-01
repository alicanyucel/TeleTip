import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { DoctorProfile, PatientProfile, TelecareMutationsService } from '../../services/telecare-mutations.service';
import { LanguageService } from '../../services/language.service';
import { TranslatePipe } from '../../pipe/translate.pipe';
import { SmartProfileComponent } from '../smart-profile/smart-profile.component';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, RouterLink, TranslatePipe, SmartProfileComponent],
  styles: [`
    .danger-card {
      max-width: 700px;
      margin-top: 1.5rem;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      border: 1px solid color-mix(in srgb, #b42318 35%, var(--border));
      border-left: 4px solid #b42318;
      background: color-mix(in srgb, #b42318 4%, var(--surface));
      border-radius: 10px;
    }
    .danger-copy { display: grid; gap: .3rem; flex: 1 1 320px; }
    .danger-copy strong { display: inline-flex; align-items: center; gap: .45rem; color: #b42318; }
    .danger-copy p { margin: 0; font-size: .9rem; color: var(--muted); line-height: 1.45; }
    :host-context([data-theme='dark']) .danger-copy strong { color: #f97066; }
    .danger-btn {
      display: inline-flex;
      align-items: center;
      gap: .45rem;
      padding: .6rem 1.05rem;
      border: 1px solid #b42318;
      border-radius: 8px;
      background: var(--surface);
      color: #b42318;
      font-weight: 700;
    }
    .danger-btn:hover:not(:disabled) { background: color-mix(in srgb, #b42318 12%, var(--surface)); }
    :host-context([data-theme='dark']) .danger-btn { border-color: #f97066; color: #fecdc9; }
  `],
  template: `
    <a routerLink="/dashboard">← {{ 'Genel bakış' | t }}</a>
    <h1>{{ 'Profilim' | t }}</h1>
    <p>{{ 'Profil iletişim bilgilerini değiştirmek giriş e-postanızı değiştirmez.' | t }}</p>
    @if (loading) { <p>{{ 'Profil yükleniyor…' | t }}</p> }
    @if (deactivated) {
      <section class="card" style="max-width:560px;display:grid;gap:.85rem">
        <strong>{{ 'Profiliniz şu an pasif durumda' | t }}</strong>
        <p class="muted" style="margin:0">{{ 'Daha önce profilinizi pasife aldığınız için bilgileriniz gizlendi. Dilerseniz tek tıkla yeniden aktifleştirebilirsiniz.' | t }}</p>
        <button type="button" class="primary" [disabled]="saving" (click)="reactivate()">
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> {{ (saving ? 'Aktifleştiriliyor…' : 'Profili Tekrar Aktifleştir') | t }}
        </button>
      </section>
    }
    @if (failed) { <p role="alert">{{ 'Profil yüklenemedi.' | t }} <button type="button" (click)="load()">{{ 'Tekrar dene' | t }}</button></p> }
    @if (patient; as profile) {
      <form class="form-card" #patientForm="ngForm" (ngSubmit)="patientForm.valid && savePatient(profile)">
        <label>{{ 'Ad' | t }}<input name="firstName" [(ngModel)]="profile.firstName" required></label>
        <label>{{ 'Soyad' | t }}<input name="lastName" [(ngModel)]="profile.lastName" required></label>
        <label>{{ 'Doğum tarihi' | t }}<input type="date" name="dateOfBirth" [(ngModel)]="profile.dateOfBirth" required></label>
        <label>{{ 'Telefon' | t }}<input name="phoneNumber" [(ngModel)]="profile.phoneNumber"></label>
        <label>{{ 'İletişim e-postası' | t }}<input type="email" name="email" [(ngModel)]="profile.email" email></label>
        <button type="submit" class="primary" [disabled]="patientForm.invalid || saving">{{ 'Kaydet' | t }}</button>
      </form>
    }
    @if (doctor; as profile) {
      <form class="form-card" #doctorForm="ngForm" (ngSubmit)="doctorForm.valid && saveDoctor(profile)">
        <label>{{ 'Ad' | t }}<input name="firstName" [(ngModel)]="profile.firstName" required></label>
        <label>{{ 'Soyad' | t }}<input name="lastName" [(ngModel)]="profile.lastName" required></label>
        <label>{{ 'Uzmanlık' | t }}<input name="specialization" [(ngModel)]="profile.specialization" required></label>
        <label>{{ 'Diploma numarası' | t }}<input name="licenseNumber" [(ngModel)]="profile.licenseNumber" required></label>
        <label>{{ 'Telefon' | t }}<input name="phoneNumber" [(ngModel)]="profile.phoneNumber"></label>
        <label>{{ 'İletişim e-postası' | t }}<input type="email" name="email" [(ngModel)]="profile.email" email></label>
        <button type="submit" class="primary" [disabled]="doctorForm.invalid || saving">{{ 'Kaydet' | t }}</button>
      </form>
    }
    @if (patient || doctor) {
      <app-smart-profile></app-smart-profile>
    }
    @if (patient || doctor) {
      <section class="card danger-card" [attr.aria-label]="'Profil durumu' | t">
        <div class="danger-copy">
          <strong><i class="fa-solid fa-user-slash" aria-hidden="true"></i> {{ 'Profili pasife alma' | t }}</strong>
          <p>{{ 'Bu işlem yalnızca klinik profilinizi gizler; giriş hesabınızı silmez. İstediğiniz zaman bu sayfadan tekrar aktifleştirebilirsiniz.' | t }}</p>
        </div>
        <button type="button" class="danger-btn" [disabled]="saving" (click)="deactivate()">
          <i class="fa-solid fa-power-off" aria-hidden="true"></i> {{ 'Profili pasife al' | t }}
        </button>
      </section>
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
    private readonly language: LanguageService,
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
      next: () => { this.saving = false; this.toastr.success(this.language.translate('Profiliniz tekrar aktifleştirildi.')); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  savePatient(profile: PatientProfile): void {
    if (this.saving) return;
    const { firstName, lastName, dateOfBirth, phoneNumber, email } = profile;
    this.saving = true;
    this.api.update('patients', profile.id, { firstName, lastName, dateOfBirth, phoneNumber: phoneNumber || null, email: email || null }).subscribe({
      next: () => { this.saving = false; this.toastr.success(this.language.translate('Profil güncellendi.')); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  saveDoctor(profile: DoctorProfile): void {
    if (this.saving) return;
    const { firstName, lastName, specialization, licenseNumber, phoneNumber, email } = profile;
    this.saving = true;
    this.api.update('doctors', profile.id, { firstName, lastName, specialization, licenseNumber, phoneNumber: phoneNumber || null, email: email || null }).subscribe({
      next: () => { this.saving = false; this.toastr.success(this.language.translate('Profil güncellendi.')); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
  async deactivate(): Promise<void> {
    const user = this.auth.session();
    if (!user || (user.role !== 'Patient' && user.role !== 'Doctor' && user.role !== 'Admin')) return;
    const result = await Swal.fire({
      title: this.language.translate('Profil pasife alınsın mı?'),
      text: this.language.translate('Profil pasife alınır; giriş hesabı silinmez. İşlemden sonra oturum kapatılır.'),
      icon: 'warning', showCancelButton: true, confirmButtonText: this.language.translate('Profili pasife al'), cancelButtonText: this.language.translate('Vazgeç')
    });
    if (!result.isConfirmed || this.saving) return;
    this.saving = true;
    this.api.delete(user.role === 'Patient' ? 'patients' : 'doctors', user.userId).subscribe({
      next: () => { this.saving = false; this.auth.logout(); this.toastr.success(this.language.translate('Profil pasife alındı.')); void this.router.navigate(['/login']); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

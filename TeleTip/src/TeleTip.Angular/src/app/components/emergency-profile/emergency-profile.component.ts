import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyProfileUpdate, EmergencyService } from '../../services/emergency.service';

@Component({
  selector: 'app-emergency-profile',
  imports: [FormsModule],
  template: `
    <section class="form-card">
      <h2>Acil durum profili</h2>
      <p>Paylaşım açıkken bu bilgiler yetkili kişilerce uygulama içindeki acil kayıtlarda görüntülenebilir.</p>
      @if (loading) { <p>Profil yükleniyor…</p> }
      @if (failed) { <p role="alert">Profil yüklenemedi. <button type="button" (click)="load()">Tekrar dene</button></p> }
      @if (profile; as item) {
        <form #profileForm="ngForm" (ngSubmit)="profileForm.valid && save()">
          <label>Alerjiler<textarea name="allergies" [(ngModel)]="item.allergies" maxlength="2000"></textarea></label>
          <label>İlaçlar<textarea name="medications" [(ngModel)]="item.medications" maxlength="2000"></textarea></label>
          <label>Sağlık durumu<textarea name="conditions" [(ngModel)]="item.conditions" maxlength="2000"></textarea></label>
          <label>Yakın adı<input name="contactName" [(ngModel)]="item.emergencyContactName" maxlength="200"></label>
          <label>Yakın telefonu<input name="contactPhone" [(ngModel)]="item.emergencyContactPhone" maxlength="30"></label>
          <label><input type="checkbox" name="sharing" [(ngModel)]="item.sharingEnabled"> Acil profil paylaşımına izin ver</label>
          <button type="submit" [disabled]="saving || profileForm.invalid">Acil profili kaydet</button>
        </form>
      }
    </section>
  `
})
export class EmergencyProfileComponent implements OnInit {
  profile: EmergencyProfileUpdate | null = null;
  loading = false;
  failed = false;
  saving = false;
  private wasSharing = false;

  constructor(
    private readonly auth: AuthService,
    private readonly api: EmergencyService,
    private readonly toastr: ToastrService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}
  ngOnInit(): void { this.load(); }
  load(): void {
    const user = this.auth.session();
    if (!user || user.role !== 'Patient') { this.failed = true; return; }
    this.loading = true; this.failed = false; this.profile = null;
    this.api.patientSettings(user.userId).subscribe({
      next: value => {
        this.profile = {
          allergies: value.emergencyAllergies, medications: value.emergencyMedications, conditions: value.emergencyConditions,
          emergencyContactName: value.emergencyContactName, emergencyContactPhone: value.emergencyContactPhone,
          sharingEnabled: value.emergencyProfileSharingEnabled
        };
        this.wasSharing = value.emergencyProfileSharingEnabled;
        this.loading = false; this.changeDetector.markForCheck();
      },
      error: () => { this.loading = false; this.failed = true; this.changeDetector.markForCheck(); }
    });
  }
  async save(): Promise<void> {
    const profile = this.profile;
    if (!profile || this.saving) return;
    if (profile.sharingEnabled && !this.wasSharing) {
      const result = await Swal.fire({ title: 'Acil profil paylaşımı açılsın mı?',
        text: 'Sağlık bilgileri yetkili uygulama içi acil durum katılımcılarınca görüntülenebilir.',
        icon: 'warning', showCancelButton: true, confirmButtonText: 'Paylaşımı aç', cancelButtonText: 'Vazgeç' });
      if (!result.isConfirmed || this.saving) return;
    }
    this.saving = true;
    this.api.updatePatientProfile({ ...profile }).subscribe({
      next: () => { this.saving = false; this.toastr.success('Acil profil kaydedildi.'); this.load(); },
      error: () => { this.saving = false; this.changeDetector.markForCheck(); }
    });
  }
}

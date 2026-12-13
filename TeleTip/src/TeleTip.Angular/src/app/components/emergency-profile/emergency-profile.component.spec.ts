import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyService } from '../../services/emergency.service';
import { EmergencyProfileComponent } from './emergency-profile.component';

describe('EmergencyProfileComponent', () => {
  it('loads the existing sharing preference and retains the other profile fields', async () => {
    const updatePatientProfile = vi.fn().mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [EmergencyProfileComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: EmergencyService, useValue: {
          patientSettings: () => of({ emergencyAllergies: 'Allergy', emergencyMedications: 'Medication',
            emergencyConditions: null, emergencyContactName: 'Contact', emergencyContactPhone: null,
            emergencyProfileSharingEnabled: true }),
          updatePatientProfile
        } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyProfileComponent);
    fixture.detectChanges();
    await fixture.componentInstance.save();
    expect(updatePatientProfile).toHaveBeenCalledWith({
      allergies: 'Allergy', medications: 'Medication', conditions: null,
      emergencyContactName: 'Contact', emergencyContactPhone: null, sharingEnabled: true
    });
  });

  it('does not enable sharing when confirmation is declined', async () => {
      const confirmation = vi.spyOn(Swal, 'fire').mockResolvedValue({
        isConfirmed: false, isDenied: false, isDismissed: true
      });
      const updatePatientProfile = vi.fn();
      TestBed.configureTestingModule({
        imports: [EmergencyProfileComponent],
        providers: [
          { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
          { provide: EmergencyService, useValue: {
            patientSettings: () => of({ emergencyAllergies: null, emergencyMedications: null, emergencyConditions: null,
              emergencyContactName: null, emergencyContactPhone: null, emergencyProfileSharingEnabled: false }),
            updatePatientProfile
          } },
          { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
        ]
      });
      try {
        const fixture = TestBed.createComponent(EmergencyProfileComponent);
        fixture.detectChanges();
        fixture.componentInstance.profile!.sharingEnabled = true;
        await fixture.componentInstance.save();
        expect(confirmation).toHaveBeenCalled();
        expect(updatePatientProfile).not.toHaveBeenCalled();
      } finally {
        confirmation.mockRestore();
      }
  });
});

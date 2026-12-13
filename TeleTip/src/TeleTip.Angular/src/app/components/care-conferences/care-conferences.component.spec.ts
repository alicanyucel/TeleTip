import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { CareConference, CareConferenceDetails, CareConferenceService } from '../../services/care-conference.service';
import { TelecareService } from '../../services/telecare.service';
import { CareConferencesComponent } from './care-conferences.component';

const conference: CareConference = {
  id: 'conference', patientId: 'patient', createdByDoctorId: 'doctor', title: 'Toplantı',
  scheduledAt: '2030-01-01T10:00:00Z', status: 0, aiSummary: null,
  patientSharingConsentAtUtc: '2030-01-01T10:00:00Z', patientSharingRevokedAtUtc: null
};
const details: CareConferenceDetails = { conference, notes: [], decisions: [], actionItems: [], participants: [] };

describe('CareConferencesComponent', () => {
  it('asks before withdrawing consent and submits only after confirmation', async () => {
    const fire = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const consent = vi.fn().mockReturnValue(of({}));
    TestBed.configureTestingModule({
      imports: [CareConferencesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: CareConferenceService, useValue: { list: () => of([conference]), details: () => of(details), consent } },
        { provide: TelecareService, useValue: {} },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    try {
      const fixture = TestBed.createComponent(CareConferencesComponent);
      fixture.detectChanges();
      fixture.componentInstance.open('conference');
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain('Doktor davet et');
      await fixture.componentInstance.changeConsent(false);
      expect(fire).toHaveBeenCalled();
      expect(consent).toHaveBeenCalledWith('conference', false);
      expect(fixture.componentInstance.hasConsent({ ...conference, patientSharingRevokedAtUtc: '2030-01-02T10:00:00Z' })).toBe(false);
    } finally { fire.mockRestore(); }
  });

  it('blocks duplicate creation after an uncertain error until the list is reloaded', () => {
    const create = vi.fn().mockReturnValue(throwError(() => new Error('network')));
    TestBed.configureTestingModule({
      imports: [CareConferencesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: CareConferenceService, useValue: { list: () => of([]), create } },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(CareConferencesComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.patientId = 'patient'; component.title = 'Toplantı'; component.scheduledAt = '2030-01-01T10:00';
    component.create();
    component.create();
    expect(create).toHaveBeenCalledTimes(1);
    expect(component.listUncertain).toBe(true);
    component.loadList();
    expect(component.listUncertain).toBe(false);
  });

  it('does not send health information for an AI summary when confirmation is declined', async () => {
    const fire = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    const generateAiSummary = vi.fn();
    TestBed.configureTestingModule({
      imports: [CareConferencesComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: CareConferenceService, useValue: { list: () => of([conference]), details: () => of(details), generateAiSummary } },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: ToastrService, useValue: { success: vi.fn(), error: vi.fn() } }
      ]
    });
    try {
      const fixture = TestBed.createComponent(CareConferencesComponent);
      fixture.detectChanges();
      fixture.componentInstance.open('conference');
      await fixture.componentInstance.generateSummary();
      expect(fire).toHaveBeenCalled();
      expect(generateAiSummary).not.toHaveBeenCalled();
    } finally { fire.mockRestore(); }
  });
});

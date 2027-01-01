import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { MedicationAdherenceService } from '../../services/medication-adherence.service';
import { TelecareService } from '../../services/telecare.service';
import { MedicationAdherenceComponent } from './medication-adherence.component';

describe('MedicationAdherenceComponent', () => {
  it('marks prescriptions within two weeks as nearing expiry', () => {
    TestBed.configureTestingModule({
      imports: [MedicationAdherenceComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: MedicationAdherenceService, useValue: {} },
        { provide: TelecareService, useValue: {} },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(MedicationAdherenceComponent);
    const component = fixture.componentInstance;
    const prescription = {
      id: 'rx-1',
      patientId: 'patient',
      doctorId: 'doctor',
      medicationName: 'Test ilaç',
      dosage: '1 tablet',
      instructions: 'Günlük',
      issuedAt: '2027-01-01T00:00:00Z',
      expiresAt: new Date(Date.now() + 10 * 86400000).toISOString()
    };

    expect(component.expiryWarningClass(prescription)).toBe('expiry-soon');
    expect(component.expiryDaysRemaining(prescription)).toBeGreaterThan(0);
  });

  it('clears the previous patient data when the selection is cleared', () => {
    TestBed.configureTestingModule({
      imports: [MedicationAdherenceComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Doctor', userId: 'doctor' }) } },
        { provide: MedicationAdherenceService, useValue: {} },
        { provide: TelecareService, useValue: { patients: () => of([]) } },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });

    const fixture = TestBed.createComponent(MedicationAdherenceComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.patientId = 'patient-1';
    component.entries = [{
      id: 'entry-1', patientId: 'patient-1', prescriptionId: 'rx-1', status: 'Taken',
      scheduledAtUtc: '2026-01-01T08:00:00Z', recordedAtUtc: '2026-01-01T08:00:00Z', notes: null
    }];
    component.days = [{ dateUtc: '2026-01-01', total: 1, taken: 1, delayed: 0, skipped: 0 }];
    component.summary = {
      totalEvents: 1, statusCounts: [], disclaimer: ''
    };

    component.patientId = '';
    component.load();

    expect(component.entries).toEqual([]);
    expect(component.days).toEqual([]);
    expect(component.summary).toBeNull();
    expect(component.loading).toBe(false);
  });
});

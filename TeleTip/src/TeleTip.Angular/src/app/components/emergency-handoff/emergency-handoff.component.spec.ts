import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { EmergencyCapsuleService } from '../../services/emergency-capsule.service';
import { EmergencyHandoffComponent } from './emergency-handoff.component';

describe('EmergencyHandoffComponent', () => {
  it('clears the one-time token before redemption and removes displayed details on request', () => {
    const redeem = vi.fn().mockReturnValue(of({
      incidentId: 'incident', incidentStatus: 0,
      patient: {
        firstName: 'Patient', lastName: 'Example', dateOfBirth: '1990-01-01',
        allergies: null, medications: null, conditions: null,
        emergencyContactName: null, emergencyContactPhone: null
      },
      incidentLocation: { latitude: 0, longitude: 0, lastPatientLocationCapturedAtUtc: null },
      ambulance: null, issuedAtUtc: '2026-01-01T00:00:00Z',
      expiresAtUtc: '2026-01-01T00:05:00Z', notice: 'Limited emergency information.'
    }));
    TestBed.configureTestingModule({
      imports: [EmergencyHandoffComponent],
      providers: [
        provideRouter([]),
        { provide: EmergencyCapsuleService, useValue: { redeem } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyHandoffComponent);
    const component = fixture.componentInstance;
    const token = 'A'.repeat(43);
    component.token = token;

    component.redeem();
    expect(component.token).toBe('');
    expect(redeem).toHaveBeenCalledWith(token);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Patient Example');

    component.clear();
    fixture.detectChanges();
    expect(component.result).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Patient Example');
  });
});

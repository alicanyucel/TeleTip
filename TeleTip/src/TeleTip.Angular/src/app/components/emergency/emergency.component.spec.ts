import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { EmergencyService } from '../../services/emergency.service';
import { EmergencyComponent } from './emergency.component';

describe('EmergencyComponent', () => {
  it('shows the 112 warning and rejects invalid coordinates', async () => {
    const createIncident = vi.fn();
    const error = vi.fn();
    TestBed.configureTestingModule({
      imports: [EmergencyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient', userId: 'patient' }) } },
        { provide: EmergencyService, useValue: { createIncident, patientSettings: () => of({
          emergencyAllergies: null, emergencyMedications: null, emergencyConditions: null,
          emergencyContactName: null, emergencyContactPhone: null, emergencyProfileSharingEnabled: false
        }) } },
        { provide: ToastrService, useValue: { error, success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('112');
    fixture.componentInstance.latitude = 91;
    fixture.componentInstance.longitude = 29;
    await fixture.componentInstance.create();
    expect(createIncident).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });

  it('shows fleet management even when there are no claimed incidents', () => {
    TestBed.configureTestingModule({
      imports: [EmergencyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Operator', userId: 'operator' }) } },
        { provide: EmergencyService, useValue: {
          openIncidents: () => of([]), myIncidents: () => of([]), ambulances: () => of([])
        } },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ambulans filosu');
    expect(fixture.nativeElement.querySelectorAll('app-emergency-fleet').length).toBe(1);
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyIncident, EmergencyService } from '../../services/emergency.service';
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
    const ambulances = vi.fn(() => of([]));
    TestBed.configureTestingModule({
      imports: [EmergencyComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { session: () => ({ role: 'Operator', userId: 'operator' }) } },
        { provide: EmergencyService, useValue: {
          openIncidents: () => of([]), myIncidents: () => of([]), ambulances
        } },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Ambulans filosu');
    expect(fixture.nativeElement.querySelectorAll('app-emergency-fleet').length).toBe(1);
    fixture.componentInstance.incidentChanged();
    expect(ambulances).toHaveBeenCalledTimes(2);
  });

  it('lets an admin create their own incident and refreshes the queue', async () => {
    const incident: EmergencyIncident = {
      id: 'incident-1', patientId: 'admin-1', operatorId: null, latitude: 41, longitude: 29,
      accuracyMeters: null, addressHint: 'Test', status: 0, ambulanceId: null, createdAt: new Date().toISOString()
    };
    const createIncident = vi.fn(() => of(incident));
    const openIncidents = vi.fn(() => of([incident]));
    const confirm = vi.spyOn(Swal, 'fire').mockResolvedValue({
      isConfirmed: true, isDenied: false, isDismissed: false
    });
    try {
      TestBed.configureTestingModule({
        imports: [EmergencyComponent],
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { session: () => ({ role: 'Admin', userId: 'admin-1' }) } },
          { provide: EmergencyService, useValue: {
            createIncident, openIncidents, myIncidents: () => of([]), ambulances: () => of([])
          } },
          { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
        ]
      });
      const fixture = TestBed.createComponent(EmergencyComponent);
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('kendi hasta profiliniz adına');
      fixture.componentInstance.latitude = 41;
      fixture.componentInstance.longitude = 29;
      fixture.componentInstance.addressHint = ' Test ';
      await fixture.componentInstance.create();
      fixture.detectChanges();
      expect(createIncident).toHaveBeenCalledWith({ latitude: 41, longitude: 29, accuracyMeters: null, addressHint: 'Test' });
      expect(openIncidents).toHaveBeenCalledTimes(2);
      expect(fixture.nativeElement.textContent).toContain('incident-1');
      expect(fixture.nativeElement.textContent).toContain('Kaydı üstlen');
    } finally {
      confirm.mockRestore();
    }
  });
});

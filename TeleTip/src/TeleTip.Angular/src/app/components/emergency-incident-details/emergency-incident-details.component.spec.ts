import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyIncident, EmergencyLocationHistory, EmergencyService } from '../../services/emergency.service';
import { EmergencyIncidentDetailsComponent } from './emergency-incident-details.component';

describe('EmergencyIncidentDetailsComponent', () => {
  it('lets an admin cancel only the ambulance assignment while retaining the incident', async () => {
    const cancelAmbulanceAssignment = vi.fn(() => of({}));
    const confirm = vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    try {
      TestBed.configureTestingModule({
        imports: [EmergencyIncidentDetailsComponent],
        providers: [
          { provide: AuthService, useValue: { session: () => ({ role: 'Admin' }), isDemo: () => true } },
          { provide: EmergencyService, useValue: {
            ambulances: () => of([]), route: () => of(null), cancelAmbulanceAssignment
          } },
          { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
        ]
      });
      const fixture = TestBed.createComponent(EmergencyIncidentDetailsComponent);
      fixture.componentRef.setInput('incident', {
        id: 'incident', patientId: 'patient', operatorId: 'admin', latitude: 40, longitude: 29,
        accuracyMeters: null, addressHint: null, status: 2, ambulanceId: 'ambulance', createdAt: ''
      });
      fixture.detectChanges();
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
      expect(buttons.some(button => button.textContent?.includes('Olayı ve görevi iptal et'))).toBe(true);
      const assignmentButton = buttons.find(button => button.textContent?.includes('Yalnızca ambulans görevini iptal et'));
      expect(assignmentButton).toBeDefined();
      assignmentButton!.click();
      await Promise.resolve();
      expect(cancelAmbulanceAssignment).toHaveBeenCalledWith('incident');
      fixture.destroy();
    } finally {
      confirm.mockRestore();
    }
  });

  it('rejects invalid coordinates and discards history from before a refresh', () => {
    const history = new Subject<EmergencyLocationHistory[]>();
    const updateLocation = vi.fn();
    const error = vi.fn();
    TestBed.configureTestingModule({
      imports: [EmergencyIncidentDetailsComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient' }) } },
        { provide: EmergencyService, useValue: { locations: () => history, events: () => of([]), updateLocation } },
        { provide: ToastrService, useValue: { error, success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyIncidentDetailsComponent);
    const incident: EmergencyIncident = {
      id: 'id', patientId: 'patient', operatorId: null, latitude: 40, longitude: 29,
      accuracyMeters: null, addressHint: null, status: 0, ambulanceId: null, createdAt: ''
    };
    fixture.componentRef.setInput('incident', incident);
    fixture.detectChanges();
    fixture.componentInstance.latitude = 91;
    fixture.componentInstance.longitude = 29;
    fixture.componentInstance.updateLocation();
    expect(updateLocation).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
    fixture.componentInstance.loadHistory();
    fixture.componentRef.setInput('incident', { ...incident });
    fixture.detectChanges();
    history.next([{ id: 'old', source: 0, latitude: 40, longitude: 29, accuracyMeters: null, createdAt: '' }]);
    history.complete();
    expect(fixture.componentInstance.historyLoaded).toBe(false);
    expect(fixture.componentInstance.locations).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('Paylaşıma açık acil profili getir');
  });
});

import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { EmergencyIncident, EmergencyLocationHistory, EmergencyService } from '../../services/emergency.service';
import { EmergencyIncidentDetailsComponent } from './emergency-incident-details.component';

describe('EmergencyIncidentDetailsComponent', () => {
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

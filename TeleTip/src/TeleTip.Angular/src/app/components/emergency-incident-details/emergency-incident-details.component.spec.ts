import { TestBed } from '@angular/core/testing';
import { ToastrService } from 'ngx-toastr';
import { Subject, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import Swal from 'sweetalert2';
import { AuthService } from '../../services/auth.service';
import { EmergencyEvent, EmergencyIncident, EmergencyLocationHistory, EmergencyService } from '../../services/emergency.service';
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

  it('translates system events, preserves user notes, and paginates both histories', () => {
    const descriptions = [
      'Operator claimed the emergency incident.',
      'Ambulance 34 ABC 123 dispatched; route: https://example.test/route',
      'Incident status changed from Dispatched to Arrived.',
      'Ambulance assignment cancelled: abc. Incident remains open.',
      'Patient location updated.',
      'Ambulance device location updated.',
      'Operator claimed the emergency incident.'
    ];
    const events = descriptions.map((details, index): EmergencyEvent => ({
      id: `event-${index}`, type: index === 6 ? 9 : 0, actorId: null, actorRole: 1, details, createdAt: ''
    }));
    const locations = Array.from({ length: 6 }, (_, index): EmergencyLocationHistory => ({
      id: `location-${index}`, source: 0, latitude: 40 + index, longitude: 29, accuracyMeters: null, createdAt: ''
    }));
    TestBed.configureTestingModule({
      imports: [EmergencyIncidentDetailsComponent],
      providers: [
        { provide: AuthService, useValue: { session: () => ({ role: 'Patient' }) } },
        { provide: EmergencyService, useValue: { locations: () => of(locations), events: () => of(events) } },
        { provide: ToastrService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyIncidentDetailsComponent);
    fixture.componentRef.setInput('incident', {
      id: 'id', patientId: 'patient', operatorId: null, latitude: 40, longitude: 29,
      accuracyMeters: null, addressHint: null, status: 0, ambulanceId: null, createdAt: ''
    });
    fixture.detectChanges();
    fixture.componentInstance.loadHistory();
    fixture.detectChanges();

    const panels = fixture.nativeElement.querySelectorAll('.history-panel') as NodeListOf<HTMLElement>;
    expect(panels[0].querySelectorAll('.timeline-item')).toHaveLength(5);
    expect(panels[1].querySelectorAll('.timeline-item')).toHaveLength(5);
    expect(panels[1].textContent).toContain('Operatör acil kaydı üstlendi.');
    expect(panels[1].textContent).toContain('34 ABC 123 plakalı ambulans atandı; rota: https://example.test/route');
    expect(panels[1].textContent).toContain('"ambulans atandı" durumundan "varış kaydedildi"');
    expect(panels[1].textContent).toContain('Ambulans görevi iptal edildi: abc.');
    (panels[1].querySelectorAll('app-search-box button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(panels[1].querySelectorAll('.timeline-item')).toHaveLength(2);
    expect(panels[1].textContent).toContain('Ambulans cihazının konumu güncellendi.');
    expect(panels[1].textContent).toContain('Operator claimed the emergency incident.');
    (panels[0].querySelectorAll('app-search-box button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(panels[0].querySelectorAll('.timeline-item')).toHaveLength(1);
    const search = panels[1].querySelector('input') as HTMLInputElement;
    search.value = 'hasta konumu';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(panels[1].querySelectorAll('.timeline-item')).toHaveLength(1);
    expect(panels[1].textContent).toContain('Hasta konumu güncellendi.');
    expect(panels[1].textContent).toContain('Sayfa 1 / 1');
    fixture.destroy();
  });
});

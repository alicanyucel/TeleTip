import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { EmergencyAmbulance, EmergencyService } from '../../services/emergency.service';
import { EmergencyRouteMapComponent } from './emergency-route-map.component';

describe('EmergencyRouteMapComponent', () => {
  it('keeps the selected ambulance live position when an older fleet response arrives', () => {
    const responses = new Subject<EmergencyAmbulance[]>();
    const oldTime = new Date(Date.now() - 30000).toISOString();
    const ambulance: EmergencyAmbulance = {
      id: 'a1', name: 'Test', plateNumber: 'TEST', latitude: 41, longitude: 29, status: 0,
      locationIsStale: false, capabilities: [], lastHeartbeatAt: oldTime, updatedAt: oldTime
    };
    TestBed.configureTestingModule({
      imports: [EmergencyRouteMapComponent],
      providers: [
        { provide: AuthService, useValue: { isDemo: () => false, getToken: (): string | null => null } },
        { provide: EmergencyService, useValue: { ambulances: () => responses.asObservable() } }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyRouteMapComponent);
    fixture.componentRef.setInput('previewAmbulance', ambulance);
    fixture.detectChanges();
    fixture.componentInstance['applyLocationUpdate']({
      ambulanceId: 'other', latitude: 1, longitude: 1, updatedAt: new Date().toISOString()
    });
    expect(fixture.componentInstance.lastUpdatedAt).toBeNull();
    fixture.componentInstance['applyLocationUpdate']({
      ambulanceId: 'a1', latitude: 42, longitude: 30, updatedAt: new Date().toISOString()
    });
    responses.next([ambulance]);
    responses.complete();
    expect(fixture.componentInstance.ambulance?.latitude).toBe(42);
    expect(fixture.componentInstance.ambulance?.longitude).toBe(30);
    fixture.destroy();
  });
});

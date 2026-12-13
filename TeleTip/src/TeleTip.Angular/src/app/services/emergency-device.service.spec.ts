import { environment } from '../environments/environment';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EmergencyCapsuleService } from './emergency-capsule.service';
import { EmergencyDeviceService } from './emergency-device.service';
import { AuthService } from './auth.service';

describe('Emergency device and capsule clients', () => {
  let device: EmergencyDeviceService;
  let capsule: EmergencyCapsuleService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([(request, next) => next(request.clone({ setHeaders: { Authorization: 'Bearer test-session' } }))])),
        provideHttpClientTesting()
      ]
    });
    device = TestBed.inject(EmergencyDeviceService);
    capsule = TestBed.inject(EmergencyCapsuleService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends the device credential without forwarding the user session', () => {
    device.heartbeat('id', 'test-device-token').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/emergency/ambulances/id/heartbeat`);
    expect(request.request.headers.get('X-Ambulance-Token')).toBe('test-device-token');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('sends one-time capsules in the request body without a session header', () => {
    capsule.redeem('test-capsule-token').subscribe();
    const request = http.expectOne(`${environment.apiUrl}/emergency/handoff-capsules/redeem`);
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.body).toEqual({ token: 'test-capsule-token' });
    request.flush({});
  });

  it('blocks anonymous device and capsule requests in demo mode', () => {
    TestBed.inject(AuthService).isDemo.set(true);
    let errors = 0;
    device.heartbeat('id', 'test-device-token').subscribe({ error: () => errors++ });
    capsule.redeem('test-capsule-token').subscribe({ error: () => errors++ });
    expect(errors).toBe(2);
    http.expectNone(`${environment.apiUrl}/emergency/ambulances/id/heartbeat`);
    http.expectNone(`${environment.apiUrl}/emergency/handoff-capsules/redeem`);
  });

  it('does not imply consent when issuing a capsule', () => {
    capsule.issue('id', 5, false).subscribe();
    const request = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/handoff-capsules`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer test-session');
    expect(request.request.body).toEqual({ lifetimeMinutes: 5, confirmed: false });
    request.flush({});
  });
});

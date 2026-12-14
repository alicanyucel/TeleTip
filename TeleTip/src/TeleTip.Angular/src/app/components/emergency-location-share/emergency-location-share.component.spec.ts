import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmergencyDeviceService } from '../../services/emergency-device.service';
import { environment } from '../../environments/environment';
import { EMERGENCY_GPS } from '../../services/emergency-gps-native';
import { EmergencyLocationShareComponent } from './emergency-location-share.component';

describe('EmergencyLocationShareComponent', () => {
  const rotateToken = vi.fn(() => of({ ambulanceId: 'a1', deviceToken: 'test-token', headerName: 'X-Ambulance-Token' }));
  const updateLocation = vi.fn(() => of({ latitude: 41, longitude: 29, accuracyMeters: 10, updatedAt: new Date().toISOString() }));
  const nativeGps = {
    status: vi.fn().mockResolvedValue({ active: false, ambulanceId: null, message: '', lastSentAt: 0 }),
    requestTrackingPermissions: vi.fn().mockResolvedValue({ granted: true }),
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined)
  };

  function setup() {
    TestBed.configureTestingModule({
      imports: [EmergencyLocationShareComponent],
      providers: [
        { provide: EmergencyDeviceService, useValue: { rotateToken, updateLocation } },
        { provide: EMERGENCY_GPS, useValue: nativeGps }
      ]
    });
    const fixture = TestBed.createComponent(EmergencyLocationShareComponent);
    fixture.componentRef.setInput('ambulance', {
      id: 'a1', name: 'Test', plateNumber: 'TEST', latitude: 41, longitude: 29, status: 0,
      locationIsStale: false, capabilities: [], lastHeartbeatAt: null, updatedAt: new Date().toISOString()
    });
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('sends fresh GPS fixes to the selected device and stops sending on stop', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('isSecureContext', true);
    const position = { coords: { latitude: 41, longitude: 29, accuracy: 10 }, timestamp: Date.now() };
    const getCurrentPosition = vi.fn((success: PositionCallback) => success(position as GeolocationPosition));
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const fixture = setup();
    await fixture.componentInstance.start();
    await Promise.resolve();

    expect(rotateToken).toHaveBeenCalledWith('a1');
    expect(updateLocation).toHaveBeenCalledWith('a1', 'test-token', { latitude: 41, longitude: 29, accuracyMeters: 10 });
    vi.advanceTimersByTime(5000);
    expect(updateLocation).toHaveBeenCalledTimes(2);
    fixture.componentInstance.stop();
    vi.advanceTimersByTime(5000);
    expect(updateLocation).toHaveBeenCalledTimes(2);
    fixture.destroy();
  });

  it('does not rotate the device key when GPS permission is denied', async () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { geolocation: {
      getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => error({} as GeolocationPositionError)
    } });
    const fixture = setup();
    await fixture.componentInstance.start();
    expect(rotateToken).not.toHaveBeenCalled();
    expect(fixture.componentInstance.message).toContain('GPS konumu alınamadı');
    fixture.destroy();
  });

  it('reports an authorization failure without starting tracking', async () => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { geolocation: {
      getCurrentPosition: (success: PositionCallback) => success({} as GeolocationPosition)
    } });
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    rotateToken.mockReturnValueOnce(throwError(() => new Error('denied')));
    const fixture = setup();
    await fixture.componentInstance.start();
    await Promise.resolve();
    expect(fixture.componentInstance.active).toBe(false);
    expect(fixture.componentInstance.message).toContain('yetkilendirilemedi');
    fixture.destroy();
  });

  it('refuses Android tracking on localhost before rotating the device key', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const originalUrl = environment.apiUrl;
    environment.apiUrl = 'https://localhost:7139/api';
    try {
      const fixture = setup();
      await Promise.resolve();
      await fixture.componentInstance.start();
      expect(rotateToken).not.toHaveBeenCalled();
      expect(fixture.componentInstance.message).toContain('localhost');
      fixture.destroy();
    } finally {
      environment.apiUrl = originalUrl;
    }
  });

  it('starts Android foreground tracking and leaves it running when the panel closes', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true, isDenied: false, isDismissed: false });
    const originalUrl = environment.apiUrl;
    environment.apiUrl = 'https://example.test/api';
    try {
      const fixture = setup();
      await Promise.resolve();
      await fixture.componentInstance.start();
      await Promise.resolve();
      expect(nativeGps.start).toHaveBeenCalledWith({ ambulanceId: 'a1', token: 'test-token', baseUrl: environment.apiUrl });
      fixture.destroy();
      expect(nativeGps.stop).not.toHaveBeenCalled();
    } finally {
      environment.apiUrl = originalUrl;
    }
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EmergencyLocation, EmergencyService } from './emergency.service';

describe('EmergencyService', () => {
  let service: EmergencyService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EmergencyService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends incident and assignment requests to the matching endpoints', () => {
    const location: EmergencyLocation & { addressHint: string | null } = { latitude: 40, longitude: 29, accuracyMeters: null, addressHint: 'Adres' };
    service.createIncident(location).subscribe();
    const create = http.expectOne('/api/emergency/incidents');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(location);
    create.flush({});
    service.openIncidents().subscribe();
    http.expectOne('/api/emergency/incidents/open').flush([]);
    service.myIncidents().subscribe();
    http.expectOne('/api/emergency/incidents/mine').flush([]);
    service.incident('id/one').subscribe();
    http.expectOne('/api/emergency/incidents/id%2Fone').flush({});
    service.claim('id').subscribe();
    const claim = http.expectOne('/api/emergency/incidents/id/claim');
    expect(claim.request.method).toBe('POST');
    claim.flush({});
    service.dispatch('id').subscribe();
    const dispatch = http.expectOne('/api/emergency/incidents/id/dispatch');
    expect(dispatch.request.method).toBe('POST');
    dispatch.flush({});
    service.updateLocation('id', location).subscribe();
    const update = http.expectOne('/api/emergency/incidents/id/patient-location');
    expect(update.request.method).toBe('PUT');
    update.flush({});
  });
});

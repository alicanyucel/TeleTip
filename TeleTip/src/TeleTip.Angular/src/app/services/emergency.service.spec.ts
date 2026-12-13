import { environment } from '../environments/environment';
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
    const create = http.expectOne(`${environment.apiUrl}/emergency/incidents`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(location);
    create.flush({});
    service.openIncidents().subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/incidents/open`).flush([]);
    service.myIncidents().subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/incidents/mine`).flush([]);
    service.incident('id/one').subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/incidents/id%2Fone`).flush({});
    service.claim('id').subscribe();
    const claim = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/claim`);
    expect(claim.request.method).toBe('POST');
    claim.flush({});
    service.dispatch('id').subscribe();
    const dispatch = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/dispatch`);
    expect(dispatch.request.method).toBe('POST');
    dispatch.flush({});
    service.updateLocation('id', location).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/patient-location`);
    expect(update.request.method).toBe('PUT');
    update.flush({});
  });

  it('uses the status, histories and fleet endpoint contracts', () => {
    service.updateIncidentStatus('id/one', 5).subscribe();
    const status = http.expectOne(`${environment.apiUrl}/emergency/incidents/id%2Fone/status`);
    expect(status.request.method).toBe('PUT');
    expect(status.request.body).toEqual({ status: 5 });
    status.flush({});
    service.locations('id').subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/incidents/id/locations`).flush([]);
    service.events('id').subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/incidents/id/events`).flush([]);
    service.ambulances().subscribe();
    http.expectOne(`${environment.apiUrl}/emergency/ambulances`).flush([]);
    service.updateAmbulanceStatus('id', 4).subscribe();
    const ambulance = http.expectOne(`${environment.apiUrl}/emergency/ambulances/id/status`);
    expect(ambulance.request.method).toBe('PUT');
    expect(ambulance.request.body).toEqual({ status: 4 });
    ambulance.flush({});
  });

  it('preserves explicit consent for emergency sharing', () => {
    service.shareHandoff('id', false).subscribe();
    const share = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/share-handoff`);
    expect(share.request.body).toEqual({ confirmed: false });
    share.flush({});
    service.recommendation('id', ['AED', 'Oxygen']).subscribe();
    const recommendation = http.expectOne(request => request.url === `${environment.apiUrl}/emergency/incidents/id/response-recommendation`);
    expect(recommendation.request.params.getAll('requiredCapabilities')).toEqual(['AED', 'Oxygen']);
    recommendation.flush({});
  });
});

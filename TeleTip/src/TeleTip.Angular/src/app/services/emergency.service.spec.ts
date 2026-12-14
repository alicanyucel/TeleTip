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
    service.cancelAmbulanceAssignment('id').subscribe();
    const cancelAssignment = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/cancel-ambulance-assignment`);
    expect(cancelAssignment.request.method).toBe('POST');
    cancelAssignment.flush({});
    service.updateLocation('id', location).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/emergency/incidents/id/patient-location`);
    expect(update.request.method).toBe('PUT');
    update.flush({});
  });

  it('uses the status, histories and fleet endpoint contracts', () => {
    const newAmbulance = { name: 'Test', plateNumber: '34 TEST', phoneNumber: '+90 555 123 45 67', latitude: 41, longitude: 29 };
    service.createAmbulance(newAmbulance).subscribe();
    const createAmbulance = http.expectOne(`${environment.apiUrl}/emergency/ambulances`);
    expect(createAmbulance.request.method).toBe('POST');
    expect(createAmbulance.request.body).toEqual(newAmbulance);
    createAmbulance.flush({});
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
    service.updateAmbulanceStatus('id', 0).subscribe();
    const reactivate = http.expectOne(`${environment.apiUrl}/emergency/ambulances/id/status`);
    expect(reactivate.request.method).toBe('PUT');
    expect(reactivate.request.body).toEqual({ status: 0 });
    reactivate.flush({});
    service.updateAvailability('id', true, ['AED', 'Oksijen']).subscribe();
    const availability = http.expectOne(`${environment.apiUrl}/emergency/ambulances/id/availability`);
    expect(availability.request.method).toBe('PUT');
    expect(availability.request.body).toEqual({ available: true, capabilities: ['AED', 'Oksijen'] });
    availability.flush({});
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

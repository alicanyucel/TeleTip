import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TelecareService } from './telecare.service';

describe('TelecareService waitlist', () => {
  let service: TelecareService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TelecareService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the waitlist API methods and request payloads', () => {
    const request = { doctorId: 'doctor', availableFrom: '2030-01-01T10:00:00Z', availableUntil: '2030-01-01T12:00:00Z' };
    service.waitlist().subscribe();
    const list = http.expectOne(`${environment.apiUrl}/telecare/waitlist`);
    expect(list.request.method).toBe('GET');
    list.flush([]);

    service.joinWaitlist(request).subscribe();
    const join = http.expectOne(`${environment.apiUrl}/telecare/waitlist`);
    expect(join.request.method).toBe('POST');
    expect(join.request.body).toEqual(request);
    join.flush({});

    service.offerWaitlistSlot('entry/id', request.availableFrom).subscribe();
    const offer = http.expectOne(`${environment.apiUrl}/telecare/waitlist/entry%2Fid/offer`);
    expect(offer.request.method).toBe('POST');
    expect(offer.request.body).toEqual({ scheduledAt: request.availableFrom });
    offer.flush({});

    service.acceptWaitlistOffer('id').subscribe();
    const accept = http.expectOne(`${environment.apiUrl}/telecare/waitlist/id/accept`);
    expect(accept.request.method).toBe('POST');
    accept.flush({});

    service.cancelWaitlistEntry('id').subscribe();
    const cancel = http.expectOne(`${environment.apiUrl}/telecare/waitlist/id`);
    expect(cancel.request.method).toBe('DELETE');
    cancel.flush(null);
  });
});

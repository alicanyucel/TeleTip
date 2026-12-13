import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TelecareMutationsService } from './telecare-mutations.service';

describe('TelecareMutationsService', () => {
  let service: TelecareMutationsService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TelecareMutationsService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('updates and deletes the requested resource with encoded IDs', () => {
    const report = { title: 'Rapor', content: 'İçerik' };
    service.update('reports', 'id/one', report).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/telecare/reports/id%2Fone`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(report);
    update.flush(null);
    service.delete('chat-messages', 'id/one').subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/telecare/chat-messages/id%2Fone`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('signs and verifies documents through separate endpoints', () => {
    service.sign('prescriptions', 'id').subscribe();
    const sign = http.expectOne(`${environment.apiUrl}/telecare/prescriptions/id/sign`);
    expect(sign.request.method).toBe('POST');
    expect(sign.request.body).toEqual({});
    sign.flush({});
    service.verifySignature('reports', 'id').subscribe();
    const verify = http.expectOne(`${environment.apiUrl}/telecare/reports/id/signature`);
    expect(verify.request.method).toBe('GET');
    verify.flush({ isValid: false });
  });

  it('sends device changes and archival to the TeleCare device endpoints', () => {
    const device = { name: 'Saat', serialNumber: '123', type: 1 };
    service.update('devices', 'id/one', device).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/telecare/devices/id%2Fone`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(device);
    update.flush(null);
    service.delete('devices', 'id/one').subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/telecare/devices/id%2Fone`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { PatientHealthToolsService } from './patient-health-tools.service';

describe('PatientHealthToolsService', () => {
  let api: PatientHealthToolsService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/telecare/patients/p%2F1`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PatientHealthToolsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses patient-scoped analysis routes and downloads FHIR as a blob', () => {
    const check = (path: string, expected: Record<string, string> = {}) => {
      const request = http.expectOne(r => r.url === `${base}${path}`);
      expect(request.request.method).toBe('GET');
      for (const [key, value] of Object.entries(expected)) expect(request.request.params.get(key)).toBe(value);
      request.flush({});
    };
    api.baseline('p/1', 30).subscribe(); check('/personal-baseline', { windowDays: '30' });
    api.continuity('p/1', 60).subscribe(); check('/measurement-continuity', { windowDays: '60' });
    api.integrity('p/1', 'from', 'to').subscribe(); check('/measurement-integrity', { fromUtc: 'from', toUtc: 'to' });
    api.deviceAgreement('p/1', 14).subscribe();
    check('/device-measurement-agreement', { windowDays: '14', matchWindowMinutes: '10' });
    api.fhirBundle('p/1', 'from', 'to').subscribe();
    const fhir = http.expectOne(r => r.url === `${base}/fhir-r4-bundle`);
    expect(fhir.request.responseType).toBe('blob');
    expect(fhir.request.params.get('fromUtc')).toBe('from');
    expect(fhir.request.params.get('toUtc')).toBe('to');
    fhir.flush(new Blob(['{}']));
  });
});

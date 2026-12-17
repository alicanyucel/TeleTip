import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { MedicationAdherenceService } from './medication-adherence.service';

describe('MedicationAdherenceService', () => {
  let api: MedicationAdherenceService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/telecare/patients/p%2F1/medication-adherence`;
  const fromUtc = '2026-01-01T00:00:00Z';
  const toUtc = '2026-01-31T23:59:59Z';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(MedicationAdherenceService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the patient-scoped routes, query parameters, and HTTP methods', () => {
    const check = (path: string, method: string, expected: Record<string, string> = {}) => {
      const request = http.expectOne(r => r.url === `${base}${path}`);
      expect(request.request.method).toBe(method);
      for (const [key, value] of Object.entries(expected)) expect(request.request.params.get(key)).toBe(value);
      request.flush({});
    };

    api.entries('p/1', fromUtc, toUtc, 2, 'Skipped').subscribe();
    check('', 'GET', { fromUtc, toUtc, page: '2', pageSize: '50', status: 'Skipped' });
    api.create('p/1', { prescriptionId: 'rx', status: 'Taken', scheduledAtUtc: fromUtc, recordedAtUtc: fromUtc, notes: null }).subscribe();
    check('', 'POST');
    api.summary('p/1', fromUtc, toUtc).subscribe(); check('/summary', 'GET', { fromUtc, toUtc });
    api.calendar('p/1', fromUtc, toUtc).subscribe(); check('/calendar', 'GET', { fromUtc, toUtc });
    api.trends('p/1', fromUtc, toUtc).subscribe(); check('/trends', 'GET', { fromUtc, toUtc });
    api.medications('p/1').subscribe(); check('/medications', 'GET');
    api.prescriptionEntries('p/1', 'rx/1', 3).subscribe();
    check('/prescriptions/rx%2F1', 'GET', { page: '3', pageSize: '50' });
    api.prescriptionSummary('p/1', 'rx/1').subscribe(); check('/prescriptions/rx%2F1/summary', 'GET');
    api.entry('p/1', 'entry/1').subscribe(); check('/entry%2F1', 'GET');
    api.update('p/1', 'entry/1', { status: 'Delayed', scheduledAtUtc: fromUtc, recordedAtUtc: null, notes: null }).subscribe();
    check('/entry%2F1', 'PUT');
    api.delete('p/1', 'entry/1').subscribe(); check('/entry%2F1', 'DELETE');
    api.confirm('p/1', 'entry/1').subscribe(); check('/entry%2F1/confirm', 'POST');
    api.skip('p/1', 'entry/1').subscribe(); check('/entry%2F1/skip', 'POST');
    api.today('p/1').subscribe(); check('/today', 'GET');
    api.skipped('p/1', fromUtc, toUtc).subscribe(); check('/skipped', 'GET', { fromUtc, toUtc });
    api.delayed('p/1', fromUtc, toUtc).subscribe(); check('/delayed', 'GET', { fromUtc, toUtc });
    api.weeklyReport('p/1', fromUtc).subscribe(); check('/reports/weekly', 'GET', { weekStarting: fromUtc });
    api.monthlyReport('p/1', 2026, 1).subscribe(); check('/reports/monthly', 'GET', { year: '2026', month: '1' });
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { MeasurementInsightsService } from './measurement-insights.service';

describe('MeasurementInsightsService', () => {
  let api: MeasurementInsightsService; let http: HttpTestingController;
  const base = `${environment.apiUrl}/telecare/patients/p%2F1/measurement-insights`;
  const range = { fromUtc: 'start', toUtc: 'end' };
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(MeasurementInsightsService); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses measurement routes with correct periods, types and encoded IDs', () => {
    const check = (path: string, expected: Record<string, string> = {}) => {
      const request = http.expectOne(r => r.url === `${base}/${path}`);
      expect(request.request.method).toBe('GET');
      for (const [key, value] of Object.entries(expected)) expect(request.request.params.get(key)).toBe(value);
      request.flush({});
    };
    api.latest('p/1').subscribe(); check('latest');
    api.latestByType('p/1', 1).subscribe(); check('latest/1');
    api.range('p/1', range, 2, 0).subscribe(); check('range', { fromUtc: 'start', toUtc: 'end', page: '2', type: '0' });
    api.summary('p/1', range).subscribe(); check('summary', range);
    for (const bucket of ['daily', 'weekly', 'monthly'] as const) {
      api.trends('p/1', range, bucket, 1).subscribe(); check(`trends/${bucket}`, { ...range, type: '1' });
    }
    api.calendar('p/1', range).subscribe(); check('calendar', range);
    api.coverage('p/1', range).subscribe(); check('coverage', range);
    api.extrema('p/1', range, 1).subscribe(); check('extrema/1', range);
    api.variability('p/1', range, 1).subscribe(); check('variability/1', range);
    api.compare('p/1', 1, range, { fromUtc: 'start2', toUtc: 'end2' }).subscribe();
    check('compare', { type: '1', firstFromUtc: 'start', firstToUtc: 'end', secondFromUtc: 'start2', secondToUtc: 'end2' });
    api.devices('p/1').subscribe(); check('devices');
    api.deviceMeasurements('p/1', 'd/1', 2, range).subscribe(); check('devices/d%2F1', { ...range, page: '2' });
    api.types('p/1').subscribe(); check('types');
    api.units('p/1', 1).subscribe(); check('units/1');
    api.today('p/1').subscribe(); check('today');
    api.recent('p/1', 3, 0).subscribe(); check('recent', { page: '3', type: '0' });
  });
});

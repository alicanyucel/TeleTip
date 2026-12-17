import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { SymptomInsightsService } from './symptom-insights.service';

describe('SymptomInsightsService', () => {
  let api: SymptomInsightsService;
  let http: HttpTestingController;
  const patientId = 'c65a8227-0c1a-4166-8575-8e15b2acfe05';
  const entryId = 'a4d7559e-4d35-4cb7-a7b1-67a35dc19b1d';
  const base = `${environment.apiUrl}/telecare/patients/${patientId}/symptoms`;
  const fromUtc = '2026-01-01T00:00:00Z';
  const toUtc = '2026-01-31T23:59:59Z';

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SymptomInsightsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the patient-scoped analytics, episode, export, and routine-review routes', () => {
    const check = (path: string, expected: Record<string, string> = {}) => {
      const request = http.expectOne(r => r.url === `${base}${path}`);
      expect(request.request.method).toBe('GET');
      for (const [key, value] of Object.entries(expected)) expect(request.request.params.get(key)).toBe(value);
      request.flush({});
    };

    api.latest(patientId).subscribe(); check('/latest', { take: '20' });
    api.byName(patientId, 'a/b', fromUtc, toUtc, 2).subscribe();
    check('/by-name/a%2Fb', { fromUtc, toUtc, page: '2', pageSize: '50' });
    api.bySeverity(patientId, 4, fromUtc, toUtc).subscribe();
    check('/severity/4', { fromUtc, toUtc, page: '1', pageSize: '50' });
    api.calendar(patientId, fromUtc, toUtc).subscribe(); check('/calendar', { fromUtc, toUtc });
    api.monthlyTrends(patientId, fromUtc, toUtc).subscribe(); check('/monthly-trends', { fromUtc, toUtc });
    api.topSymptoms(patientId, fromUtc, toUtc).subscribe(); check('/top-symptoms', { fromUtc, toUtc, take: '10' });
    api.highSeverity(patientId, fromUtc, toUtc).subscribe(); check('/high-severity', { fromUtc, toUtc, take: '100' });
    api.counts(patientId, fromUtc, toUtc).subscribe(); check('/counts', { fromUtc, toUtc });
    api.frequency(patientId, 'a/b', fromUtc, toUtc).subscribe(); check('/frequency/a%2Fb', { fromUtc, toUtc });
    api.oldest(patientId).subscribe(); check('/oldest', { take: '20' });
    api.severityDistribution(patientId, fromUtc, toUtc).subscribe(); check('/severity-distribution', { fromUtc, toUtc });

    api.export(patientId, fromUtc, toUtc).subscribe();
    const exportRequest = http.expectOne(r => r.url === `${base}/export`);
    expect(exportRequest.request.responseType).toBe('blob');
    exportRequest.flush(new Blob(['symptoms']));

    api.episode(patientId, entryId).subscribe(); check(`/${entryId}/episode-profile`);
    api.saveEpisode(patientId, entryId, {
      onsetAtUtc: null, durationMinutes: null, bodyLocation: null, patientReportedTrigger: null,
      patientReportedRelief: null, associatedSymptoms: null, activityImpact: 'None'
    }).subscribe();
    const saveEpisode = http.expectOne(r => r.url === `${base}/${entryId}/episode-profile`);
    expect(saveEpisode.request.method).toBe('PUT'); saveEpisode.flush({});

    api.consultationBrief(patientId, fromUtc, toUtc, 2).subscribe();
    check('/consultation-brief', {
      fromUtc, toUtc, windowHours: '6', measurementWindowMinutes: '60', page: '2', pageSize: '50'
    });

    api.reviewRoutine(patientId, {
      daysRepresented: 7, meals: [], typicalBedtime: null, typicalWakeTime: null,
      reportedSleepHours: null, sleepQuality: null, nightAwakenings: null, routineNotes: 'note', consultationId: null
    }).subscribe();
    const routine = http.expectOne(`${environment.apiUrl}/telecare/patients/${patientId}/routine-review`);
    expect(routine.request.method).toBe('POST');
    expect(routine.request.body.routineNotes).toBe('note');
    routine.flush({});
  });
});

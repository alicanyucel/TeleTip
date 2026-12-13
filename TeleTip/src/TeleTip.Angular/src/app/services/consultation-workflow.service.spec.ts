import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConsultationWorkflowService, ReadinessRequest } from './consultation-workflow.service';

describe('ConsultationWorkflowService', () => {
  let api: ConsultationWorkflowService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ConsultationWorkflowService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the status and readiness routes and preserves the stated checks', () => {
    const request: ReadinessRequest = {
      patientIdentityConfirmed: true, patientLocationConfirmed: false, privacyAndAbilityToSpeakConfirmed: true,
      emergencyPlanReviewed: false, relevantRecordsReviewed: true, audioVideoConnectionChecked: false
    };
    api.status('id/one').subscribe();
    const status = http.expectOne(`${environment.apiUrl}/telecare/consultations/id%2Fone/status`);
    expect(status.request.method).toBe('GET');
    status.flush({});
    api.readinessHistory('id/one').subscribe();
    http.expectOne(`${environment.apiUrl}/telecare/consultations/id%2Fone/readiness-checklist`).flush([]);
    api.submitReadiness('id/one', request).subscribe();
    const submit = http.expectOne(`${environment.apiUrl}/telecare/consultations/id%2Fone/readiness-checklist`);
    expect(submit.request.method).toBe('POST');
    expect(submit.request.body).toEqual(request);
    submit.flush({});
  });

  it('uses the filtered agenda routes and history page', () => {
    api.upcoming().subscribe();
    http.expectOne(`${environment.apiUrl}/telecare/agenda/upcoming`).flush([]);
    api.today().subscribe();
    http.expectOne(`${environment.apiUrl}/telecare/agenda/today`).flush([]);
    api.unconfirmed().subscribe();
    http.expectOne(`${environment.apiUrl}/telecare/agenda/unconfirmed`).flush([]);
    api.summary().subscribe();
    http.expectOne(`${environment.apiUrl}/telecare/agenda/summary`).flush({ statusCounts: [], nextScheduledAtUtc: null });
    api.history(2).subscribe();
    const history = http.expectOne(`${environment.apiUrl}/telecare/agenda/history?page=2`);
    expect(history.request.method).toBe('GET');
    history.flush({ page: 2, pageSize: 25, totalCount: 26, items: [] });
    api.calendar('2030-01-01T10:00:00.000Z', '2030-01-02T10:00:00.000Z').subscribe();
    const calendar = http.expectOne(request => request.url === `${environment.apiUrl}/telecare/agenda/calendar`);
    expect(calendar.request.params.get('fromUtc')).toBe('2030-01-01T10:00:00.000Z');
    expect(calendar.request.params.get('toUtc')).toBe('2030-01-02T10:00:00.000Z');
    calendar.flush([]);
  });
});

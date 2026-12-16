import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CareActionItem, CareActionItemUpdate } from '../models/telecare.model';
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

describe('TelecareService care action items', () => {
  let service: TelecareService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TelecareService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the care task list, filter, detail, update, assignment, and status endpoints', () => {
    const root = `${environment.apiUrl}/care-action-items`;
    const item: CareActionItem = { id: 'item', conferenceId: 'conference', patientId: 'patient', description: 'Task',
      status: 0, dueAt: null, createdByDoctorId: 'doctor', assignedDoctorId: 'doctor', completedAt: null };
    const page = { page: 2, pageSize: 20, totalCount: 1, items: [item] };

    service.careTasks(2, 20, { status: 0, dueFromUtc: '2030-01-01T00:00:00Z', dueToUtc: '2030-01-02T00:00:00Z' }).subscribe();
    const all = http.expectOne(request => request.url === root);
    expect(all.request.method).toBe('GET');
    expect(all.request.params.get('page')).toBe('2');
    expect(all.request.params.get('pageSize')).toBe('20');
    expect(all.request.params.get('status')).toBe('0');
    expect(all.request.params.get('dueFromUtc')).toBe('2030-01-01T00:00:00Z');
    expect(all.request.params.get('dueToUtc')).toBe('2030-01-02T00:00:00Z');
    all.flush(page);

    service.myCareTasks(1, 25, 1).subscribe();
    const mine = http.expectOne(request => request.url === `${root}/mine`);
    expect(mine.request.params.get('status')).toBe('1');
    mine.flush(page);

    for (const [path, call] of [
      ['overdue', () => service.overdueCareTasks()],
      ['due-soon', () => service.dueSoonCareTasks()],
      ['due-today', () => service.dueTodayCareTasks()]
    ] as const) {
      call().subscribe();
      const request = http.expectOne(`${root}/${path}`);
      expect(request.request.method).toBe('GET');
      request.flush([item]);
    }

    service.careTasksSummary().subscribe();
    const summary = http.expectOne(`${root}/summary`);
    expect(summary.request.method).toBe('GET');
    summary.flush({ statusCounts: [], overdueOpenItems: 0 });

    service.careTasksForPatient('patient/id', 1, 10).subscribe();
    const patient = http.expectOne(`${root}/patients/patient%2Fid?page=1&pageSize=10`);
    expect(patient.request.method).toBe('GET');
    patient.flush(page);

    service.careTasksForConference('conference/id').subscribe();
    const conference = http.expectOne(`${root}/conferences/conference%2Fid`);
    expect(conference.request.method).toBe('GET');
    conference.flush([item]);

    service.careTask('item/id').subscribe();
    const detail = http.expectOne(`${root}/item%2Fid`);
    expect(detail.request.method).toBe('GET');
    detail.flush(item);

    const update: CareActionItemUpdate = { description: 'Updated', dueAtUtc: null };
    service.updateCareTask('item/id', update).subscribe();
    const updateRequest = http.expectOne(`${root}/item%2Fid`);
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual(update);
    updateRequest.flush(item);

    service.reassignCareTask('item/id', 'doctor-2').subscribe();
    const assign = http.expectOne(`${root}/item%2Fid/assignee`);
    expect(assign.request.method).toBe('PUT');
    expect(assign.request.body).toEqual({ assignedDoctorId: 'doctor-2' });
    assign.flush(item);

    for (const action of ['start', 'complete', 'cancel'] as const) {
      service.careTaskAction('item/id', action).subscribe();
      const actionRequest = http.expectOne(`${root}/item%2Fid/${action}`);
      expect(actionRequest.request.method).toBe('POST');
      actionRequest.flush(item);
    }
  });
});

describe('TelecareService patient profile', () => {
  let service: TelecareService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(TelecareService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the patient profile, symptom summary, symptom page, and health timeline endpoints', () => {
    const root = `${environment.apiUrl}/telecare/patients/patient`;

    service.patient('patient').subscribe();
    const profile = http.expectOne(root);
    expect(profile.request.method).toBe('GET');
    profile.flush({ id: 'patient' });

    service.patientSymptomSummary('patient', '2030-01-01T00:00:00Z', '2030-01-31T00:00:00Z').subscribe();
    const summary = http.expectOne(request => request.url === `${root}/symptoms/summary`);
    expect(summary.request.params.get('fromUtc')).toBe('2030-01-01T00:00:00Z');
    expect(summary.request.params.get('toUtc')).toBe('2030-01-31T00:00:00Z');
    summary.flush({});

    service.symptoms('patient', '2030-01-01T00:00:00Z', '2030-01-31T00:00:00Z', 2, 10).subscribe();
    const symptoms = http.expectOne(request => request.url === `${root}/symptoms`);
    expect(symptoms.request.params.get('page')).toBe('2');
    expect(symptoms.request.params.get('pageSize')).toBe('10');
    symptoms.flush({ page: 2, pageSize: 10, totalCount: 0, items: [] });

    service.patientHealthTimeline('patient', '2030-01-01T00:00:00Z', '2030-01-31T00:00:00Z', 3, 25).subscribe();
    const timeline = http.expectOne(request => request.url === `${root}/health-timeline`);
    expect(timeline.request.params.get('page')).toBe('3');
    expect(timeline.request.params.get('pageSize')).toBe('25');
    timeline.flush({ page: 3, pageSize: 25, totalCount: 0, events: [] });
  });
});

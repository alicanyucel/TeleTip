import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { PatientReportExplanationService } from './patient-report-explanation.service';

describe('PatientReportExplanationService', () => {
  let api: PatientReportExplanationService;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/telecare/reports/report%2F1/plain-language-explanation`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(PatientReportExplanationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads explanations and uses explicit draft-generation and approval actions', () => {
    api.get('report/1').subscribe();
    const get = http.expectOne(url);
    expect(get.request.method).toBe('GET');
    get.flush({});

    api.generate('report/1').subscribe();
    const generate = http.expectOne(url);
    expect(generate.request.method).toBe('POST');
    expect(generate.request.body).toEqual({});
    generate.flush({});

    api.approve('report/1').subscribe();
    const approve = http.expectOne(`${url}/approve`);
    expect(approve.request.method).toBe('POST');
    expect(approve.request.body).toEqual({});
    approve.flush({});
  });
});

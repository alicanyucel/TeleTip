import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { RadiologyOrderRequest, RadiologyReportRequest, RadiologyService } from './radiology.service';

describe('RadiologyService', () => {
  let api: RadiologyService;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/radiology`;
  const order = `${base}/orders/order%2F1`;
  const report = `${base}/reports/report%2F1`;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(RadiologyService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the correct routes, HTTP methods and request bodies for orders', () => {
    const body: RadiologyOrderRequest = { dicomStudyId: null, requestedExam: 'Tetkik', clinicalIndication: 'Endikasyon', priority: 1 };
    api.orders().subscribe(); http.expectOne(`${base}/orders`).flush([]);
    api.worklist().subscribe(); http.expectOne(`${base}/worklist`).flush([]);
    api.order('order/1').subscribe(); http.expectOne(order).flush({});
    api.createOrder('patient', body).subscribe();
    let request = http.expectOne(`${base}/orders`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ patientId: 'patient', ...body }); request.flush({});
    api.updateOrder('order/1', body).subscribe();
    request = http.expectOne(order); expect(request.request.method).toBe('PUT'); expect(request.request.body).toEqual(body); request.flush({});
    api.cancelOrder('order/1').subscribe();
    request = http.expectOne(order); expect(request.request.method).toBe('DELETE'); request.flush(null);
    api.assignOrder('order/1', 'doctor').subscribe();
    request = http.expectOne(`${order}/assign`); expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ radiologistId: 'doctor' }); request.flush({});
    api.startOrder('order/1').subscribe(); request = http.expectOne(`${order}/start`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({}); request.flush({});
    api.completeOrder('order/1').subscribe(); request = http.expectOne(`${order}/complete`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({}); request.flush({});
  });

  it('uses the correct routes, HTTP methods and request bodies for reports and critical results', () => {
    const body: RadiologyReportRequest = { findings: 'Bulgular', impression: 'Sonuç', recommendation: null, isCriticalResult: true };
    api.reports().subscribe(); http.expectOne(`${base}/reports`).flush([]);
    api.report('report/1').subscribe(); http.expectOne(report).flush({});
    api.createReport('order', body).subscribe();
    let request = http.expectOne(`${base}/reports`); expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ radiologyOrderId: 'order', ...body }); request.flush({});
    api.updateReport('report/1', body).subscribe();
    request = http.expectOne(report); expect(request.request.method).toBe('PUT'); expect(request.request.body).toEqual(body); request.flush({});
    api.deleteReport('report/1').subscribe(); request = http.expectOne(report); expect(request.request.method).toBe('DELETE'); request.flush(null);
    api.submitPreliminary('report/1').subscribe(); request = http.expectOne(`${report}/preliminary`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({}); request.flush({});
    api.signReport('report/1').subscribe(); request = http.expectOne(`${report}/sign`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({}); request.flush({});
    api.verifyReport('report/1').subscribe(); request = http.expectOne(`${report}/verify`); expect(request.request.method).toBe('GET'); request.flush({});
    const amendment = { findings: 'Yeni', impression: 'Sonuç', recommendation: 'Öneri' };
    api.amendReport('report/1', amendment).subscribe(); request = http.expectOne(`${report}/amend`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual(amendment); request.flush({});
    api.acknowledgeCritical('report/1').subscribe(); request = http.expectOne(`${base}/critical-results/report%2F1/acknowledge`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).toEqual({}); request.flush({});
  });
});

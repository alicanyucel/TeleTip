import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IoTService } from './iot.service';

describe('IoTService', () => {
  let service: IoTService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(IoTService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the device and measurement API contracts', () => {
    const device = { patientId: 'patient', name: 'Saat', serialNumber: '123', type: 0 };
    service.list().subscribe();
    const list = http.expectOne(`${environment.apiUrl}/iot/devices`);
    expect(list.request.method).toBe('GET');
    list.flush([]);
    service.create(device).subscribe();
    const create = http.expectOne(`${environment.apiUrl}/iot/devices`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(device);
    create.flush({});
    service.get('device/id').subscribe();
    http.expectOne(`${environment.apiUrl}/iot/devices/device%2Fid`).flush({});
    service.update('id', device).subscribe();
    const update = http.expectOne(`${environment.apiUrl}/iot/devices/id`);
    expect(update.request.method).toBe('PUT');
    update.flush({});
    service.measurements('id', 2, 10).subscribe();
    const listMeasurements = http.expectOne(`${environment.apiUrl}/iot/devices/id/measurements?page=2&pageSize=10`);
    expect(listMeasurements.request.method).toBe('GET');
    listMeasurements.flush({ items: [], page: 2, pageSize: 10, totalCount: 0 });
    const measurement = { type: 0, value: 80, unit: 'bpm', measuredAt: '2026-01-01T10:00:00Z' };
    service.createMeasurement('id', measurement).subscribe();
    const createMeasurement = http.expectOne(`${environment.apiUrl}/iot/devices/id/measurements`);
    expect(createMeasurement.request.method).toBe('POST');
    expect(createMeasurement.request.body).toEqual(measurement);
    createMeasurement.flush({});
    service.measurement('id', 'measurement/id').subscribe();
    http.expectOne(`${environment.apiUrl}/iot/devices/id/measurements/measurement%2Fid`).flush({});
    service.delete('id').subscribe();
    const remove = http.expectOne(`${environment.apiUrl}/iot/devices/id`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });
});

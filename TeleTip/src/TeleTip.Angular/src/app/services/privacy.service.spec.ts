import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PrivacyService } from './privacy.service';

describe('PrivacyService', () => {
  let service: PrivacyService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PrivacyService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the appropriate endpoint and body for requests and deletion requests', () => {
    service.submit('Correction', 'Düzeltme').subscribe();
    const correction = http.expectOne(`${environment.apiUrl}/privacy/requests`);
    expect(correction.request.method).toBe('POST');
    expect(correction.request.body).toEqual({ type: 'Correction', details: 'Düzeltme' });
    correction.flush({});

    service.submit('Deletion', 'Silme').subscribe();
    const deletion = http.expectOne(`${environment.apiUrl}/privacy/deletion-requests`);
    expect(deletion.request.method).toBe('POST');
    expect(deletion.request.body).toEqual({ type: 'Deletion', details: 'Silme' });
    deletion.flush({});
  });

  it('loads requests and downloads the export as a blob', () => {
    service.requests().subscribe();
    const requests = http.expectOne(`${environment.apiUrl}/privacy/requests`);
    expect(requests.request.method).toBe('GET');
    requests.flush([]);

    service.exportData().subscribe();
    const exportRequest = http.expectOne(`${environment.apiUrl}/privacy/export`);
    expect(exportRequest.request.method).toBe('GET');
    expect(exportRequest.request.responseType).toBe('blob');
    exportRequest.flush(new Blob(['{}'], { type: 'application/json' }));
  });
});

import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BlockchainService } from './blockchain.service';

describe('BlockchainService', () => {
  let service: BlockchainService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BlockchainService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('reads, notarizes and revokes a record without sending health data', () => {
    service.registration('report', 'record/id').subscribe();
    const registration = http.expectOne(`${environment.apiUrl}/blockchain/health-records/report/record%2Fid`);
    expect(registration.request.method).toBe('GET');
    registration.flush({});
    service.notarize('report', 'record/id').subscribe();
    const notarization = http.expectOne(`${environment.apiUrl}/blockchain/health-records/report/record%2Fid/notarize`);
    expect(notarization.request.method).toBe('POST');
    expect(notarization.request.body).toEqual({});
    notarization.flush({});
    service.revoke('report', 'record/id').subscribe();
    const revoke = http.expectOne(`${environment.apiUrl}/blockchain/health-records/report/record%2Fid`);
    expect(revoke.request.method).toBe('DELETE');
    revoke.flush({});
  });
});

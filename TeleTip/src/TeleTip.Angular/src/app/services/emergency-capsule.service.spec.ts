import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../environments/environment';
import { AuthService } from './auth.service';
import { EmergencyCapsuleService } from './emergency-capsule.service';

describe('EmergencyCapsuleService', () => {
  let api: EmergencyCapsuleService;
  let http: HttpTestingController;
  const token = 'A'.repeat(43);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: { isDemo: () => false } }
      ]
    });
    api = TestBed.inject(EmergencyCapsuleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a capsule only with explicit confirmation and redeems with the token in the request body', () => {
    api.issue('incident/1', 5, true).subscribe();
    const issue = http.expectOne(`${environment.apiUrl}/emergency/incidents/incident%2F1/handoff-capsules`);
    expect(issue.request.method).toBe('POST');
    expect(issue.request.body).toEqual({ lifetimeMinutes: 5, confirmed: true });
    issue.flush({});

    api.redeem(token).subscribe();
    const redeem = http.expectOne(`${environment.apiUrl}/emergency/handoff-capsules/redeem`);
    expect(redeem.request.method).toBe('POST');
    expect(redeem.request.params.keys()).toEqual([]);
    expect(redeem.request.url).not.toContain(token);
    expect(redeem.request.body).toEqual({ token });
    expect(redeem.request.headers.has('Authorization')).toBe(false);
    redeem.flush({});
  });
});

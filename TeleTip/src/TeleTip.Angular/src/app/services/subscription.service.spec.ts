import { environment } from '../environments/environment';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SubscriptionService } from './subscription.service';

describe('SubscriptionService', () => {
  let service: SubscriptionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(SubscriptionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the subscription API and preserves the checkout body', () => {
    service.plans().subscribe();
    const plans = http.expectOne(`${environment.apiUrl}/subscriptions/plans`);
    expect(plans.request.method).toBe('GET');
    plans.flush([]);

    service.current().subscribe();
    const current = http.expectOne(`${environment.apiUrl}/subscriptions/current`);
    expect(current.request.method).toBe('GET');
    current.flush({ hasSubscription: false });

    const request = { planCode: 'MONTHLY', identityNumber: '00000000000', address: 'Adres', city: 'Şehir', zipCode: '00000' };
    service.checkout(request).subscribe();
    const checkout = http.expectOne(`${environment.apiUrl}/subscriptions/checkout`);
    expect(checkout.request.method).toBe('POST');
    expect(checkout.request.body).toEqual(request);
    checkout.flush({});

    service.cancel('id').subscribe();
    const cancel = http.expectOne(`${environment.apiUrl}/subscriptions/id/cancel`);
    expect(cancel.request.method).toBe('POST');
    expect(cancel.request.body).toEqual({});
    cancel.flush({});
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import Swal from 'sweetalert2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SubscriptionService } from '../../services/subscription.service';
import { SubscriptionsComponent } from './subscriptions.component';

describe('SubscriptionsComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('rejects unsafe payment URLs and reloads the actual subscription status', () => {
    const api = {
      checkout: vi.fn().mockReturnValue(of({ paymentPageUrl: 'javascript:alert(1)' })),
      current: vi.fn().mockReturnValue(of({ hasSubscription: false }))
    };
    const toastr = { error: vi.fn() };
    TestBed.configureTestingModule({
      imports: [SubscriptionsComponent],
      providers: [provideRouter([]), { provide: SubscriptionService, useValue: api }, { provide: ToastrService, useValue: toastr }]
    });
    const component = TestBed.createComponent(SubscriptionsComponent).componentInstance;
    component.current = { hasSubscription: false };
    component.selectedPlan = { id: '1', code: 'MONTHLY', name: 'Aylık', description: '', price: 1, currency: 'TRY', durationMonths: 1 };
    component.identityNumber = '00000000000';
    component.address = 'Adres';
    component.city = 'Şehir';
    component.zipCode = '00000';

    component.checkout();

    expect(component.paymentUrl).toBeNull();
    expect(component.identityNumber).toBe('');
    expect(api.current).toHaveBeenCalledOnce();
    expect(toastr.error).toHaveBeenCalled();
  });

  it('does not cancel when confirmation is dismissed', async () => {
    const api = { cancel: vi.fn() };
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false, isDenied: false, isDismissed: true });
    TestBed.configureTestingModule({
      imports: [SubscriptionsComponent],
      providers: [provideRouter([]), { provide: SubscriptionService, useValue: api }, { provide: ToastrService, useValue: {} }]
    });
    const component = TestBed.createComponent(SubscriptionsComponent).componentInstance;
    component.current = {
      hasSubscription: true,
      subscription: { id: 'id', planCode: 'MONTHLY', planName: 'Aylık', status: 'Aktif', startedAtUtc: null, endsAtUtc: null, cancelledAtUtc: null, paymentId: null }
    };
    await component.cancel('id');
    expect(api.cancel).not.toHaveBeenCalled();
    expect(component.busy).toBe(false);
  });

  it('provides the secure checkout link without marking the subscription active', () => {
    const api = { checkout: vi.fn().mockReturnValue(of({ paymentPageUrl: 'https://sandbox.example.test/checkout' })) };
    TestBed.configureTestingModule({
      imports: [SubscriptionsComponent],
      providers: [provideRouter([]), { provide: SubscriptionService, useValue: api }, { provide: ToastrService, useValue: {} }]
    });
    const component = TestBed.createComponent(SubscriptionsComponent).componentInstance;
    component.current = { hasSubscription: false };
    component.selectedPlan = { id: '1', code: 'MONTHLY', name: 'Aylık', description: '', price: 1, currency: 'TRY', durationMonths: 1 };
    component.identityNumber = '00000000000';
    component.address = 'Adres';
    component.city = 'Şehir';
    component.zipCode = '00000';
    component.checkout();
    expect(component.paymentUrl).toBe('https://sandbox.example.test/checkout');
    expect(component.current.hasSubscription).toBe(false);
    component.checkout();
    expect(api.checkout).toHaveBeenCalledOnce();
  });
});

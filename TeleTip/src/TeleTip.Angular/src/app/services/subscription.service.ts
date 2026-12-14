import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  durationMonths: number;
}

export interface Subscription {
  id: string;
  planCode: string;
  planName: string;
  status: string;
  startedAtUtc: string | null;
  endsAtUtc: string | null;
  cancelledAtUtc: string | null;
  paymentId: string | null;
}

export interface CurrentSubscription {
  hasSubscription: boolean;
  subscription?: Subscription;
}

export interface CheckoutRequest {
  planCode: string;
  identityNumber: string;
  address: string;
  city: string;
  zipCode: string;
}

export interface CheckoutResponse {
  subscriptionId: string;
  planCode: string;
  price: number;
  currency: string;
  durationMonths: number;
  status: string;
  paymentPageUrl: string;
}

@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private readonly base = `${environment.apiUrl}/subscriptions`;

  constructor(private readonly http: HttpClient) {}

  plans() { return this.http.get<SubscriptionPlan[]>(`${this.base}/plans`); }
  current() { return this.http.get<CurrentSubscription>(`${this.base}/current`); }
  checkout(request: CheckoutRequest) { return this.http.post<CheckoutResponse>(`${this.base}/checkout`, request); }
  updatePlan(id: string, planCode: string) { return this.http.put<Subscription>(`${this.base}/${encodeURIComponent(id)}`, { planCode }); }
  cancel(id: string) { return this.http.post<Subscription>(`${this.base}/${encodeURIComponent(id)}/cancel`, {}); }
}

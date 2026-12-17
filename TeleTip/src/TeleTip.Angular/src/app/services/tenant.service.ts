import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface TenantLimits { maxDoctors: number | null; maxPatients: number | null; maxDevices: number | null; }

export interface TenantInfo {
  slug: string;
  name: string;
  planCode: string;
  planName: string;
  primaryColor?: string | null;
  logoUrl?: string | null;
  registrationKey?: string | null;
  limits: TenantLimits;
  usage: { doctors: number; patients: number; devices: number };
}

export interface TenantPlan extends TenantLimits { code: string; name: string; advancedFeatures: boolean; }

export interface RegisterTenantRequest {
  slug: string;
  name: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  adminPassword: string;
}

@Injectable({ providedIn: 'root' })
export class TenantService {
  private readonly url = `${environment.apiUrl}/tenants`;

  constructor(private readonly http: HttpClient) {}

  register(request: RegisterTenantRequest) {
    return this.http.post<{ slug: string; name: string; planCode: string }>(`${this.url}/register`, request);
  }

  current() {
    return this.http.get<TenantInfo>(`${this.url}/current`);
  }

  plans() {
    return this.http.get<TenantPlan[]>(`${this.url}/plans`);
  }

  update(body: { name: string; primaryColor: string | null; logoUrl: string | null }) {
    return this.http.put<void>(`${this.url}/current`, body);
  }

  changePlan(planCode: string) {
    return this.http.put<void>(`${this.url}/current/plan`, { planCode });
  }

  rotateKey() {
    return this.http.post<{ registrationKey: string }>(`${this.url}/current/registration-key`, {});
  }
}

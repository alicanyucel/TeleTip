import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { EmergencyLocation, EmergencyPatientProfile } from './emergency.service';
import { AuthService } from './auth.service';
import { anonymousHttpClient } from './demo-http';

export interface EmergencyCapsuleIssued {
  incidentId: string;
  token: string;
  redeemEndpoint: string;
  issuedAtUtc: string;
  expiresAtUtc: string;
  notice: string;
}

export interface EmergencyCapsule {
  incidentId: string;
  incidentStatus: number;
  patient: EmergencyPatientProfile & { dateOfBirth: string };
  incidentLocation: EmergencyLocation & { lastPatientLocationCapturedAtUtc: string | null };
  ambulance: { name: string; plateNumber: string; status: number } | null;
  issuedAtUtc: string;
  expiresAtUtc: string;
  notice: string;
}

@Injectable({ providedIn: 'root' })
export class EmergencyCapsuleService {
  private readonly anonymousHttp: HttpClient;
  private readonly base = `${environment.apiUrl}/emergency`;
  constructor(private readonly http: HttpClient, backend: HttpBackend, auth: AuthService) {
    this.anonymousHttp = anonymousHttpClient(backend, auth);
  }
  issue(incidentId: string, lifetimeMinutes: number, confirmed: boolean) {
    return this.http.post<EmergencyCapsuleIssued>(
      `${this.base}/incidents/${encodeURIComponent(incidentId)}/handoff-capsules`, { lifetimeMinutes, confirmed }
    );
  }
  redeem(token: string) {
    return this.anonymousHttp.post<EmergencyCapsule>(`${this.base}/handoff-capsules/redeem`, { token });
  }
  publicKey() {
    return this.anonymousHttp.get<{ algorithm: string; hash: string; publicKeyPem: string }>(`${this.base}/offline-relay/public-key`);
  }
  redeemRelay(ciphertextBase64: string) {
    return this.anonymousHttp.post<EmergencyCapsule>(`${this.base}/offline-relay/redeem`, { ciphertextBase64 });
  }
}

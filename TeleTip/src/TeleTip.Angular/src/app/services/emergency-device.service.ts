import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { EmergencyLocation, EmergencyLocationResponse } from './emergency.service';
import { AuthService } from './auth.service';
import { anonymousHttpClient } from './demo-http';

export interface AmbulanceDeviceToken {
  ambulanceId: string;
  deviceToken: string;
  headerName: string;
}

@Injectable({ providedIn: 'root' })
export class EmergencyDeviceService {
  private readonly anonymousHttp: HttpClient;
  private readonly base = `${environment.apiUrl}/emergency`;

  constructor(private readonly http: HttpClient, backend: HttpBackend, auth: AuthService) {
    this.anonymousHttp = anonymousHttpClient(backend, auth);
  }

  rotateToken(ambulanceId: string) {
    return this.http.post<AmbulanceDeviceToken>(`${this.ambulanceUrl(ambulanceId)}/device-token`, {});
  }
  updateLocation(ambulanceId: string, token: string, location: EmergencyLocation) {
    return this.anonymousHttp.put<EmergencyLocationResponse>(`${this.ambulanceUrl(ambulanceId)}/device-location`, location, {
      headers: { 'X-Ambulance-Token': token }
    });
  }
  heartbeat(ambulanceId: string, token: string) {
    return this.anonymousHttp.post<{ ambulanceId: string; lastHeartbeatAt: string; status: number }>(
      `${this.ambulanceUrl(ambulanceId)}/heartbeat`, {}, { headers: { 'X-Ambulance-Token': token } }
    );
  }
  acknowledge(incidentId: string, token: string) {
    return this.anonymousHttp.post<{ incidentId: string; type: number; acknowledgedAt: string }>(
      `${this.base}/incidents/${encodeURIComponent(incidentId)}/acknowledgements`, {},
      { headers: { 'X-Ambulance-Token': token } }
    );
  }
  private ambulanceUrl(id: string): string { return `${this.base}/ambulances/${encodeURIComponent(id)}`; }
}

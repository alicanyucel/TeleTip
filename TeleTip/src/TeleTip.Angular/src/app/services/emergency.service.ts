import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface EmergencyIncident {
  id: string;
  patientId: string;
  operatorId: string | null;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  addressHint: string | null;
  status: number;
  ambulanceId: string | null;
  createdAt: string;
}

export interface EmergencyLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
}

export interface EmergencyAmbulance {
  id: string;
  name: string;
  plateNumber: string;
  latitude: number;
  longitude: number;
  status: number;
  locationIsStale: boolean;
}

export interface AmbulanceDispatch {
  incident: EmergencyIncident;
  ambulance: EmergencyAmbulance;
  destinationLatitude: number;
  destinationLongitude: number;
  navigationUrl: string;
}

@Injectable({ providedIn: 'root' })
export class EmergencyService {
  private readonly base = `${environment.apiUrl}/emergency`;
  constructor(private readonly http: HttpClient) {}

  createIncident(request: EmergencyLocation & { addressHint: string | null }) {
    return this.http.post<EmergencyIncident>(`${this.base}/incidents`, request);
  }
  incident(id: string) { return this.http.get<EmergencyIncident>(this.incidentUrl(id)); }
  openIncidents() { return this.http.get<EmergencyIncident[]>(`${this.base}/incidents/open`); }
  myIncidents() { return this.http.get<EmergencyIncident[]>(`${this.base}/incidents/mine`); }
  claim(id: string) { return this.http.post<EmergencyIncident>(`${this.incidentUrl(id)}/claim`, {}); }
  dispatch(id: string) { return this.http.post<AmbulanceDispatch>(`${this.incidentUrl(id)}/dispatch`, {}); }
  updateLocation(id: string, location: EmergencyLocation) {
    return this.http.put<EmergencyIncident>(`${this.incidentUrl(id)}/patient-location`, location);
  }
  private incidentUrl(id: string): string { return `${this.base}/incidents/${encodeURIComponent(id)}`; }
}

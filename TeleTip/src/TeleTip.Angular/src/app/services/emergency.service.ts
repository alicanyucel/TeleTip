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

export interface EmergencyLocationResponse extends EmergencyLocation { updatedAt: string }

export interface EmergencyLocationHistory extends EmergencyLocation {
  id: string;
  source: number;
  createdAt: string;
}

export interface EmergencyEvent {
  id: string;
  type: number;
  actorId: string | null;
  actorRole: number;
  details: string | null;
  createdAt: string;
}

export interface EmergencyAmbulance {
  id: string;
  name: string;
  plateNumber: string;
  phoneNumber?: string | null;
  latitude: number;
  longitude: number;
  status: number;
  locationIsStale: boolean;
  capabilities: string[];
  lastHeartbeatAt: string | null;
  updatedAt: string;
}

export interface EmergencySnapshot {
  ambulances: EmergencyAmbulance[];
  openIncidents: EmergencyIncident[];
  myIncidents: EmergencyIncident[];
}

export interface EmergencyPatientProfile {
  firstName: string;
  lastName: string;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
}

export interface EmergencyProfileUpdate {
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  sharingEnabled: boolean;
}

export interface PatientEmergencySettings {
  emergencyAllergies: string | null;
  emergencyMedications: string | null;
  emergencyConditions: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyProfileSharingEnabled: boolean;
}

export interface EmergencyRoute {
  incidentId: string;
  ambulanceId: string;
  distanceMeters: number;
  distanceKilometers: number;
  durationSeconds: number;
  estimatedArrivalMinutes: number;
  geometry: { type: string; coordinates: number[][] };
  mapProvider: string;
  disclaimer: string;
}

export interface EmergencyRouteAlternatives {
  incidentId: string;
  ambulanceId: string;
  generatedAt: string;
  mapProvider: string;
  disclaimer: string;
  alternatives: Array<Pick<EmergencyRoute, 'distanceMeters' | 'distanceKilometers' | 'durationSeconds' | 'estimatedArrivalMinutes' | 'geometry'> & { rank: number }>;
}

export interface EmergencyRouteGuidance extends Omit<EmergencyRoute, 'geometry'> {
  language: string;
  steps: Array<{ instruction: string; roadName: string; distanceMeters: number; durationSeconds: number; longitude: number; latitude: number }>;
}

export interface EmergencyResponseCandidate {
  ambulance: EmergencyAmbulance;
  estimatedDistanceMeters: number | null;
  estimatedArrivalMinutes: number | null;
  eligible: boolean;
  reasons: string[];
  routeUrl: string | null;
}

export interface EmergencyRecommendation {
  incidentId: string;
  generatedAt: string;
  estimateDisclaimer: string;
  recommended: EmergencyResponseCandidate | null;
  candidates: EmergencyResponseCandidate[];
}

export interface EmergencyHandoffReport {
  incident: EmergencyIncident;
  ambulance: EmergencyAmbulance | null;
  patientEmergencyProfile: EmergencyPatientProfile | null;
  events: Array<Pick<EmergencyEvent, 'type' | 'actorRole' | 'details' | 'createdAt'>>;
  locations: Array<Omit<EmergencyLocationHistory, 'id'>>;
  generatedAt: string;
}

export interface SharedEmergencyHandoff {
  incidentId: string;
  patientId: string;
  patientFirstName: string;
  patientLastName: string;
  status: number;
  latestPatientLocation: (EmergencyLocation & { capturedAtUtc: string }) | null;
  locationFreshnessNotice: string | null;
  patientProfile: EmergencyPatientProfile;
  sharedAtUtc: string;
  deliveryScope: string;
}

export interface EmergencyMetrics {
  from: string;
  to: string;
  totalIncidents: number;
  completedIncidents: number;
  cancelledIncidents: number;
  escalationCount: number;
  averageOperatorResponseSeconds: number | null;
  averageDispatchSeconds: number | null;
  averageDispatchToArrivalSeconds: number | null;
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
  dispatch(id: string, ambulanceId?: string) {
    const params: Record<string, string> = {};
    if (ambulanceId) params['ambulanceId'] = ambulanceId;
    return this.http.post<AmbulanceDispatch>(`${this.incidentUrl(id)}/dispatch`, {}, { params });
  }
  cancelAmbulanceAssignment(id: string) {
    return this.http.post<EmergencyIncident>(`${this.incidentUrl(id)}/cancel-ambulance-assignment`, {});
  }
  updateLocation(id: string, location: EmergencyLocation) {
    return this.http.put<EmergencyLocationResponse>(`${this.incidentUrl(id)}/patient-location`, location);
  }
  updateIncidentStatus(id: string, status: 3 | 4 | 5) {
    return this.http.put<EmergencyIncident>(`${this.incidentUrl(id)}/status`, { status });
  }
  locations(id: string) { return this.http.get<EmergencyLocationHistory[]>(`${this.incidentUrl(id)}/locations`); }
  events(id: string) { return this.http.get<EmergencyEvent[]>(`${this.incidentUrl(id)}/events`); }
  snapshot() { return this.http.get<EmergencySnapshot>(`${this.base}/tracking/live`); }
  ambulances() { return this.http.get<EmergencyAmbulance[]>(`${this.base}/ambulances`); }
  createAmbulance(request: { name: string; plateNumber: string; phoneNumber: string; latitude: number; longitude: number }) {
    return this.http.post<EmergencyAmbulance>(`${this.base}/ambulances`, request);
  }
  updateAmbulanceLocation(id: string, location: EmergencyLocation) {
    return this.http.put<EmergencyLocationResponse>(`${this.ambulanceUrl(id)}/location`, location);
  }
  updateAmbulanceStatus(id: string, status: 0 | 4) {
    return this.http.put<EmergencyAmbulance>(`${this.ambulanceUrl(id)}/status`, { status });
  }
  updateAvailability(id: string, available: boolean, capabilities: string[]) {
    return this.http.put<EmergencyAmbulance>(`${this.ambulanceUrl(id)}/availability`, { available, capabilities });
  }
  updatePatientProfile(request: EmergencyProfileUpdate) {
    return this.http.put<void>(`${this.base}/patient-profile`, request);
  }
  patientSettings(id: string) {
    return this.http.get<PatientEmergencySettings>(`${environment.apiUrl}/telecare/patients/${encodeURIComponent(id)}`);
  }
  patientEmergencyProfile(id: string) {
    return this.http.get<EmergencyPatientProfile>(`${this.incidentUrl(id)}/patient-emergency-profile`);
  }
  escalate(id: string, reason: string) {
    return this.http.post<{ incidentId: string; reason: string; escalatedAt: string }>(`${this.incidentUrl(id)}/escalations`, { reason });
  }
  acknowledge(id: string) {
    return this.http.post<{ incidentId: string; type: number; acknowledgedAt: string }>(`${this.incidentUrl(id)}/acknowledgements`, {});
  }
  metrics(days: number) {
    return this.http.get<EmergencyMetrics>(`${this.base}/operations/metrics`, { params: { days } });
  }
  recommendation(id: string, requiredCapabilities: string[] = []) {
    return this.http.get<EmergencyRecommendation>(`${this.incidentUrl(id)}/response-recommendation`, {
      params: { requiredCapabilities }
    });
  }
  route(id: string, ambulanceId: string) {
    return this.http.get<EmergencyRoute>(`${this.incidentUrl(id)}/route`, { params: { ambulanceId } });
  }
  routeAlternatives(id: string, ambulanceId: string) {
    return this.http.get<EmergencyRouteAlternatives>(`${this.incidentUrl(id)}/route-alternatives`, { params: { ambulanceId } });
  }
  routeGuidance(id: string, ambulanceId: string, language: 'tr' | 'en') {
    return this.http.get<EmergencyRouteGuidance>(`${this.incidentUrl(id)}/route-guidance`, { params: { ambulanceId, language } });
  }
  handoffReport(id: string) {
    return this.http.get<EmergencyHandoffReport>(`${this.incidentUrl(id)}/handoff-report`);
  }
  shareHandoff(id: string, confirmed: boolean) {
    return this.http.post<SharedEmergencyHandoff>(`${this.incidentUrl(id)}/share-handoff`, { confirmed });
  }
  private incidentUrl(id: string): string { return `${this.base}/incidents/${encodeURIComponent(id)}`; }
  private ambulanceUrl(id: string): string { return `${this.base}/ambulances/${encodeURIComponent(id)}`; }
}

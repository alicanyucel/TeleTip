import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface CareConference {
  id: string;
  patientId: string;
  createdByDoctorId: string;
  title: string;
  scheduledAt: string;
  status: number;
  aiSummary: string | null;
  patientSharingConsentAtUtc: string | null;
  patientSharingRevokedAtUtc: string | null;
}

export interface CareConferenceDetails {
  conference: CareConference;
  notes: Array<{ id: string; authorRole: number; content: string; createdAt: string }>;
  decisions: Array<{ id: string; decision: string; createdAt: string }>;
  actionItems: Array<{ id: string; description: string; assignedDoctorId: string; createdByDoctorId: string; status: number; dueAt: string | null }>;
  participants: Array<{ id: string; doctorId: string; status: number; invitedAtUtc: string }>;
}

@Injectable({ providedIn: 'root' })
export class CareConferenceService {
  private readonly base = `${environment.apiUrl}/care-conferences`;
  constructor(private readonly http: HttpClient) {}

  list() { return this.http.get<CareConference[]>(this.base); }
  details(id: string) { return this.http.get<CareConferenceDetails>(this.url(id)); }
  create(patientId: string, title: string, scheduledAt: string) {
    return this.http.post<CareConference>(this.base, { patientId, title, scheduledAt });
  }
  consent(id: string, consented: boolean) {
    return this.http.put<{ id: string; patientSharingConsentAtUtc: string | null }>(`${this.url(id)}/sharing-consent`, { consented });
  }
  invite(id: string, doctorId: string) {
    return this.http.post<unknown>(`${this.url(id)}/participants`, { doctorId });
  }
  accept(id: string) { return this.http.post<unknown>(`${this.url(id)}/participants/accept`, {}); }
  status(id: string, status: 1 | 2 | 3) {
    return this.http.put<CareConference>(`${this.url(id)}/status`, { status });
  }
  addNote(id: string, content: string) { return this.http.post<unknown>(`${this.url(id)}/notes`, { content }); }
  addDecision(id: string, decision: string) { return this.http.post<unknown>(`${this.url(id)}/decisions`, { decision }); }
  addActionItem(id: string, assignedDoctorId: string, description: string, dueAt: string | null) {
    return this.http.post<unknown>(`${this.url(id)}/action-items`, { assignedDoctorId, description, dueAt });
  }
  updateActionItemStatus(id: string, status: 1 | 2 | 3) {
    return this.http.put<unknown>(`${this.base}/action-items/${encodeURIComponent(id)}/status`, { status });
  }
  generateAiSummary(id: string) {
    return this.http.post<{ conferenceId: string; analysisResult: string; disclaimer: string }>(`${this.url(id)}/ai-summary`, {});
  }
  private url(id: string): string { return `${this.base}/${encodeURIComponent(id)}`; }
}

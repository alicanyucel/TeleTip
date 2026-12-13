import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { Consultation, Page } from '../models/telecare.model';

export interface ConsultationWorkflowStatus {
  id: string;
  status: number;
  scheduledAtUtc: string;
  startedAtUtc: string | null;
  endedAtUtc: string | null;
  patientConfirmedAtUtc: string | null;
  doctorConfirmedAtUtc: string | null;
  cancellationReason: string | null;
}

export interface ReadinessRequest {
  patientIdentityConfirmed: boolean;
  patientLocationConfirmed: boolean;
  privacyAndAbilityToSpeakConfirmed: boolean;
  emergencyPlanReviewed: boolean;
  relevantRecordsReviewed: boolean;
  audioVideoConnectionChecked: boolean;
}

export interface ReadinessChecklist extends ReadinessRequest {
  id: string;
  checklistVersion: number;
  reviewedAtUtc: string;
  isComplete: boolean;
}

export interface ConsultationAgendaSummary {
  statusCounts: Array<{ status: number; count: number }>;
  nextScheduledAtUtc: string | null;
}

@Injectable({ providedIn: 'root' })
export class ConsultationWorkflowService {
  private readonly base = `${environment.apiUrl}/telecare/consultations`;
  private readonly agenda = `${environment.apiUrl}/telecare/agenda`;
  constructor(private readonly http: HttpClient) {}

  status(id: string) {
    return this.http.get<ConsultationWorkflowStatus>(`${this.url(id)}/status`);
  }
  upcoming() { return this.http.get<Consultation[]>(`${this.agenda}/upcoming`); }
  today() { return this.http.get<Consultation[]>(`${this.agenda}/today`); }
  unconfirmed() { return this.http.get<Consultation[]>(`${this.agenda}/unconfirmed`); }
  history(page: number) {
    return this.http.get<Page<Consultation>>(`${this.agenda}/history`, { params: { page } });
  }
  calendar(fromUtc: string, toUtc: string) {
    return this.http.get<Consultation[]>(`${this.agenda}/calendar`, { params: { fromUtc, toUtc } });
  }
  summary() { return this.http.get<ConsultationAgendaSummary>(`${this.agenda}/summary`); }
  readinessHistory(id: string) {
    return this.http.get<ReadinessChecklist[]>(`${this.url(id)}/readiness-checklist`);
  }
  submitReadiness(id: string, request: ReadinessRequest) {
    return this.http.post<ReadinessChecklist>(`${this.url(id)}/readiness-checklist`, request);
  }
  private url(id: string): string {
    return `${this.base}/${encodeURIComponent(id)}`;
  }
}

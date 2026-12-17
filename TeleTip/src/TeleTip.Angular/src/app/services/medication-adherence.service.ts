import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { Page, Prescription } from '../models/telecare.model';

export type MedicationAdherenceStatus = 'Taken' | 'Delayed' | 'Skipped';

export interface MedicationAdherenceEntry {
  id: string;
  patientId: string;
  prescriptionId: string;
  status: MedicationAdherenceStatus;
  scheduledAtUtc: string;
  recordedAtUtc: string | null;
  notes: string | null;
}

export interface MedicationAdherenceSummary {
  patientId: string;
  fromUtc: string;
  toUtc: string;
  totalEvents: number;
  statusCounts: Array<{ status: MedicationAdherenceStatus; count: number }>;
  disclaimer: string;
}

export interface MedicationAdherenceDay {
  dateUtc: string;
  total: number;
  taken: number;
  delayed: number;
  skipped: number;
}

export interface MedicationAdherencePrescriptionSummary {
  prescriptionId: string;
  total: number;
  statuses: Array<{ status: MedicationAdherenceStatus; count: number }>;
  disclaimer: string;
}

export interface MedicationAdherenceReport {
  patientId: string;
  fromUtc: string;
  toUtc: string;
  totalEvents: number;
  statusCounts: Array<{ status: MedicationAdherenceStatus; count: number }>;
  disclaimer: string;
}

@Injectable({ providedIn: 'root' })
export class MedicationAdherenceService {
  constructor(private readonly http: HttpClient) {}

  entries(patientId: string, fromUtc: string, toUtc: string, page: number, status?: MedicationAdherenceStatus) {
    const params: Record<string, string | number> = { fromUtc, toUtc, page, pageSize: 50 };
    if (status) params['status'] = status;
    return this.http.get<Page<MedicationAdherenceEntry> & { disclaimer: string }>(
      `${this.base(patientId)}`, { params }
    );
  }
  create(patientId: string, request: Omit<MedicationAdherenceEntry, 'id' | 'patientId'>) {
    return this.http.post<MedicationAdherenceEntry>(this.base(patientId), request);
  }
  summary(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<MedicationAdherenceSummary>(`${this.base(patientId)}/summary`, { params: { fromUtc, toUtc } });
  }
  calendar(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<{ days: MedicationAdherenceDay[]; disclaimer?: string }>(
      `${this.base(patientId)}/calendar`, { params: { fromUtc, toUtc } }
    );
  }
  trends(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<Array<{ dateUtc: string; status: MedicationAdherenceStatus; count: number }>>(
      `${this.base(patientId)}/trends`, { params: { fromUtc, toUtc } }
    );
  }
  medications(patientId: string) {
    return this.http.get<Prescription[]>(`${this.base(patientId)}/medications`);
  }
  prescriptionEntries(patientId: string, prescriptionId: string, page: number) {
    return this.http.get<Page<MedicationAdherenceEntry>>(
      `${this.base(patientId)}/prescriptions/${encodeURIComponent(prescriptionId)}`, { params: { page, pageSize: 50 } }
    );
  }
  prescriptionSummary(patientId: string, prescriptionId: string) {
    return this.http.get<MedicationAdherencePrescriptionSummary>(
      `${this.base(patientId)}/prescriptions/${encodeURIComponent(prescriptionId)}/summary`
    );
  }
  entry(patientId: string, entryId: string) {
    return this.http.get<MedicationAdherenceEntry>(`${this.base(patientId)}/${encodeURIComponent(entryId)}`);
  }
  update(patientId: string, entryId: string, request: Omit<MedicationAdherenceEntry, 'id' | 'patientId' | 'prescriptionId'>) {
    return this.http.put<MedicationAdherenceEntry>(`${this.base(patientId)}/${encodeURIComponent(entryId)}`, request);
  }
  delete(patientId: string, entryId: string) {
    return this.http.delete<void>(`${this.base(patientId)}/${encodeURIComponent(entryId)}`);
  }
  confirm(patientId: string, entryId: string) {
    return this.http.post<MedicationAdherenceEntry>(`${this.base(patientId)}/${encodeURIComponent(entryId)}/confirm`, {});
  }
  skip(patientId: string, entryId: string) {
    return this.http.post<MedicationAdherenceEntry>(`${this.base(patientId)}/${encodeURIComponent(entryId)}/skip`, {});
  }
  today(patientId: string) {
    return this.http.get<MedicationAdherenceEntry[]>(`${this.base(patientId)}/today`);
  }
  skipped(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<MedicationAdherenceEntry[]>(`${this.base(patientId)}/skipped`, { params: { fromUtc, toUtc } });
  }
  delayed(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<MedicationAdherenceEntry[]>(`${this.base(patientId)}/delayed`, { params: { fromUtc, toUtc } });
  }
  weeklyReport(patientId: string, weekStarting: string) {
    return this.http.get<MedicationAdherenceReport>(`${this.base(patientId)}/reports/weekly`, { params: { weekStarting } });
  }
  monthlyReport(patientId: string, year: number, month: number) {
    return this.http.get<MedicationAdherenceReport>(`${this.base(patientId)}/reports/monthly`, { params: { year, month } });
  }

  private base(patientId: string): string {
    return `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}/medication-adherence`;
  }
}

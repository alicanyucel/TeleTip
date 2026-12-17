import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { Page } from '../models/telecare.model';

export interface SymptomEntryDetail {
  id: string;
  patientId: string;
  symptom: string;
  severity: number;
  notes: string | null;
  reportedAtUtc: string;
}

export interface SymptomCounts {
  totalCount: number;
  activeDays: number;
  averageSeverity: number | null;
}

export interface SymptomFrequency {
  symptom: string;
  count: number;
}

export interface SymptomFrequencyDetail extends SymptomFrequency {
  activeDays: number;
  averageSeverity: number | null;
  lastReportedAtUtc: string | null;
}

export interface SymptomCalendarDay {
  dateUtc: string;
  count: number;
  averageSeverity: number;
  maximumSeverity: number;
}

export interface SymptomMonthlyTrend {
  year: number;
  month: number;
  count: number;
  averageSeverity: number;
  maximumSeverity: number;
}

export interface SymptomEpisodeProfile {
  patientSymptomEntryId: string;
  patientId: string;
  onsetAtUtc: string | null;
  durationMinutes: number | null;
  bodyLocation: string | null;
  patientReportedTrigger: string | null;
  patientReportedRelief: string | null;
  associatedSymptoms: string | null;
  activityImpact: 'None' | 'Mild' | 'Moderate' | 'Severe';
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface SymptomEpisodeRequest {
  onsetAtUtc: string | null;
  durationMinutes: number | null;
  bodyLocation: string | null;
  patientReportedTrigger: string | null;
  patientReportedRelief: string | null;
  associatedSymptoms: string | null;
  activityImpact: SymptomEpisodeProfile['activityImpact'];
}

export interface SymptomConsultationBrief {
  totalSymptoms: number;
  medicationEventsConsidered: number;
  medicationEventsTruncated: boolean;
  measurementsConsidered: number;
  measurementsTruncated: boolean;
  disclaimer: string;
  items: Array<{
    symptomEntryId: string;
    symptom: string;
    severity: number;
    reportedAtUtc: string;
    episodeProfile: SymptomEpisodeProfile | null;
    nearestPriorMedicationEvent: {
      medicationName: string;
      status: string;
      scheduledAtUtc: string;
      recordedAtUtc: string;
      minutesBeforeSymptom: number;
    } | null;
    nearbyMeasurements: Array<{
      type: number | string;
      value: number;
      unit: string;
      measuredAtUtc: string;
      minutesFromSymptom: number;
    }>;
  }>;
}

export interface RoutineReviewRequest {
  daysRepresented: number;
  meals: Array<{ mealName: string; time: string | null; description: string | null }>;
  typicalBedtime: string | null;
  typicalWakeTime: string | null;
  reportedSleepHours: number | null;
  sleepQuality: number | null;
  nightAwakenings: number | null;
  routineNotes: string | null;
  consultationId: string | null;
}

export interface RoutineReviewResponse {
  analysis: { analysisId: string; summary: string; analyzedAtUtc: string; daysRepresented: number; type: string };
  disclaimer: string;
}

@Injectable({ providedIn: 'root' })
export class SymptomInsightsService {
  constructor(private readonly http: HttpClient) {}

  private base(patientId: string): string {
    return `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}/symptoms`;
  }
  private params(fromUtc: string, toUtc: string, extras: Record<string, string | number> = {}): HttpParams {
    let params = new HttpParams().set('fromUtc', fromUtc).set('toUtc', toUtc);
    for (const [key, value] of Object.entries(extras)) params = params.set(key, value);
    return params;
  }

  latest(patientId: string, take = 20) {
    return this.http.get<SymptomEntryDetail[]>(`${this.base(patientId)}/latest`, { params: { take } });
  }
  byName(patientId: string, symptom: string, fromUtc: string, toUtc: string, page = 1) {
    return this.http.get<Page<SymptomEntryDetail>>(`${this.base(patientId)}/by-name/${encodeURIComponent(symptom)}`,
      { params: this.params(fromUtc, toUtc, { page, pageSize: 50 }) });
  }
  bySeverity(patientId: string, severity: number, fromUtc: string, toUtc: string, page = 1) {
    return this.http.get<Page<SymptomEntryDetail>>(`${this.base(patientId)}/severity/${severity}`,
      { params: this.params(fromUtc, toUtc, { page, pageSize: 50 }) });
  }
  calendar(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<SymptomCalendarDay[]>(`${this.base(patientId)}/calendar`, { params: this.params(fromUtc, toUtc) });
  }
  monthlyTrends(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<{ months: SymptomMonthlyTrend[]; disclaimer: string }>(
      `${this.base(patientId)}/monthly-trends`, { params: this.params(fromUtc, toUtc) });
  }
  topSymptoms(patientId: string, fromUtc: string, toUtc: string, take = 10) {
    return this.http.get<SymptomFrequency[]>(`${this.base(patientId)}/top-symptoms`, { params: this.params(fromUtc, toUtc, { take }) });
  }
  highSeverity(patientId: string, fromUtc: string, toUtc: string, take = 100) {
    return this.http.get<{ items: SymptomEntryDetail[]; disclaimer: string }>(
      `${this.base(patientId)}/high-severity`, { params: this.params(fromUtc, toUtc, { take }) });
  }
  counts(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<SymptomCounts>(`${this.base(patientId)}/counts`, { params: this.params(fromUtc, toUtc) });
  }
  frequency(patientId: string, symptom: string, fromUtc: string, toUtc: string) {
    return this.http.get<SymptomFrequencyDetail>(`${this.base(patientId)}/frequency/${encodeURIComponent(symptom)}`,
      { params: this.params(fromUtc, toUtc) });
  }
  oldest(patientId: string, take = 20) {
    return this.http.get<SymptomEntryDetail[]>(`${this.base(patientId)}/oldest`, { params: { take } });
  }
  severityDistribution(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<Array<{ severity: number; count: number }>>(
      `${this.base(patientId)}/severity-distribution`, { params: this.params(fromUtc, toUtc) });
  }
  export(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get(`${this.base(patientId)}/export`, { params: this.params(fromUtc, toUtc), responseType: 'blob' });
  }
  episode(patientId: string, entryId: string) {
    return this.http.get<SymptomEpisodeProfile>(`${this.base(patientId)}/${encodeURIComponent(entryId)}/episode-profile`);
  }
  saveEpisode(patientId: string, entryId: string, request: SymptomEpisodeRequest) {
    return this.http.put<SymptomEpisodeProfile>(`${this.base(patientId)}/${encodeURIComponent(entryId)}/episode-profile`, request);
  }
  consultationBrief(patientId: string, fromUtc: string, toUtc: string, page = 1) {
    return this.http.get<SymptomConsultationBrief>(`${this.base(patientId)}/consultation-brief`,
      { params: this.params(fromUtc, toUtc, { windowHours: 6, measurementWindowMinutes: 60, page, pageSize: 50 }) });
  }
  reviewRoutine(patientId: string, request: RoutineReviewRequest) {
    return this.http.post<RoutineReviewResponse>(
      `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}/routine-review`, request);
  }
}

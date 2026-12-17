import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface PatientReportExplanation {
  medicalReportId: string;
  aiAnalysisId: string;
  reportTitle: string;
  reportIssuedAtUtc: string;
  plainLanguageText: string;
  status: string;
  generatedAtUtc: string;
  approvedAtUtc: string | null;
  approvedByDoctorId: string | null;
  disclaimer: string;
}

@Injectable({ providedIn: 'root' })
export class PatientReportExplanationService {
  constructor(private readonly http: HttpClient) {}

  get(reportId: string) {
    return this.http.get<PatientReportExplanation>(this.url(reportId));
  }
  generate(reportId: string) {
    return this.http.post<PatientReportExplanation>(this.url(reportId), {});
  }
  approve(reportId: string) {
    return this.http.post<PatientReportExplanation>(`${this.url(reportId)}/approve`, {});
  }
  private url(reportId: string): string {
    return `${environment.apiUrl}/telecare/reports/${encodeURIComponent(reportId)}/plain-language-explanation`;
  }
}

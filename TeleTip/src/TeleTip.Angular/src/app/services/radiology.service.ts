import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export type RadiologyPriority = 0 | 1 | 2;
export interface RadiologyOrder {
  id: string;
  patientId: string;
  orderingDoctorId: string;
  dicomStudyId: string | null;
  assignedRadiologistId: string | null;
  requestedExam: string;
  clinicalIndication: string;
  priority: RadiologyPriority;
  status: number;
  createdAt: string;
}
export interface RadiologyOrderRequest {
  dicomStudyId: string | null;
  requestedExam: string;
  clinicalIndication: string;
  priority: RadiologyPriority;
}
export interface RadiologyReport {
  id: string;
  radiologyOrderId: string;
  patientId: string;
  radiologistId: string;
  dicomStudyId: string | null;
  findings: string;
  impression: string;
  recommendation: string | null;
  isCriticalResult: boolean;
  status: number;
  signedByDoctorId: string | null;
  signedAtUtc: string | null;
  signatureHash: string | null;
  createdAt: string;
}
export interface RadiologyReportRequest {
  findings: string;
  impression: string;
  recommendation: string | null;
  isCriticalResult: boolean;
}
export type RadiologyAmendmentRequest = Omit<RadiologyReportRequest, 'isCriticalResult'>;
export interface RadiologyVerification {
  id: string;
  status: number;
  signedByDoctorId: string | null;
  signedAtUtc: string | null;
  isValid: boolean;
}
export interface CriticalRadiologyResult {
  id: string;
  radiologyReportId: string;
  orderingDoctorId: string;
  acknowledgedByUserId: string | null;
  acknowledgedAtUtc: string | null;
  notificationChannel: string;
}

@Injectable({ providedIn: 'root' })
export class RadiologyService {
  private readonly base = `${environment.apiUrl}/radiology`;
  constructor(private readonly http: HttpClient) {}

  private orderUrl(id: string): string { return `${this.base}/orders/${encodeURIComponent(id)}`; }
  private reportUrl(id: string): string { return `${this.base}/reports/${encodeURIComponent(id)}`; }
  orders() { return this.http.get<RadiologyOrder[]>(`${this.base}/orders`); }
  worklist() { return this.http.get<RadiologyOrder[]>(`${this.base}/worklist`); }
  order(id: string) { return this.http.get<RadiologyOrder>(this.orderUrl(id)); }
  createOrder(patientId: string, request: RadiologyOrderRequest) {
    return this.http.post<RadiologyOrder>(`${this.base}/orders`, { patientId, ...request });
  }
  updateOrder(id: string, request: RadiologyOrderRequest) { return this.http.put<RadiologyOrder>(this.orderUrl(id), request); }
  cancelOrder(id: string) { return this.http.delete<void>(this.orderUrl(id)); }
  assignOrder(id: string, radiologistId: string) {
    return this.http.post<RadiologyOrder>(`${this.orderUrl(id)}/assign`, { radiologistId });
  }
  startOrder(id: string) { return this.http.post<RadiologyOrder>(`${this.orderUrl(id)}/start`, {}); }
  completeOrder(id: string) { return this.http.post<RadiologyOrder>(`${this.orderUrl(id)}/complete`, {}); }
  reports() { return this.http.get<RadiologyReport[]>(`${this.base}/reports`); }
  report(id: string) { return this.http.get<RadiologyReport>(this.reportUrl(id)); }
  createReport(radiologyOrderId: string, request: RadiologyReportRequest) {
    return this.http.post<RadiologyReport>(`${this.base}/reports`, { radiologyOrderId, ...request });
  }
  updateReport(id: string, request: RadiologyReportRequest) { return this.http.put<RadiologyReport>(this.reportUrl(id), request); }
  deleteReport(id: string) { return this.http.delete<void>(this.reportUrl(id)); }
  submitPreliminary(id: string) { return this.http.post<RadiologyReport>(`${this.reportUrl(id)}/preliminary`, {}); }
  signReport(id: string) { return this.http.post<RadiologyReport>(`${this.reportUrl(id)}/sign`, {}); }
  verifyReport(id: string) { return this.http.get<RadiologyVerification>(`${this.reportUrl(id)}/verify`); }
  amendReport(id: string, request: RadiologyAmendmentRequest) {
    return this.http.post<RadiologyReport>(`${this.reportUrl(id)}/amend`, request);
  }
  acknowledgeCritical(id: string) {
    return this.http.post<CriticalRadiologyResult>(`${this.base}/critical-results/${encodeURIComponent(id)}/acknowledge`, {});
  }
}

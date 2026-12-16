import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { AgendaItem, AgendaRequest, AiAnalysis, CareActionItem, CareActionItemUpdate, CareActionItemsSummary, ChatMessage, Consultation, DashboardSummary, Device, Doctor, HealthMeasurement, MedicalReport, NotificationItem, NotificationPreferences, Page, Patient, PatientHealthTimeline, Prescription, Symptom, SymptomRequest, WaitlistEntry } from '../models/telecare.model';

@Injectable({ providedIn: 'root' })
export class TelecareService {
  private readonly base = environment.apiUrl;
  constructor(private readonly http: HttpClient) {}

  dashboard() { return this.http.get<DashboardSummary>(`${this.base}/dashboard/summary`); }
  patients() { return this.http.get<Patient[]>(`${this.base}/telecare/patients`); }
  patient(id: string) { return this.http.get<Patient>(`${this.base}/telecare/patients/${encodeURIComponent(id)}`); }
  doctors() { return this.http.get<Doctor[]>(`${this.base}/telecare/doctors`); }
  consultations() { return this.http.get<Consultation[]>(`${this.base}/telecare/consultations`); }
  waitlist() { return this.http.get<WaitlistEntry[]>(`${this.base}/telecare/waitlist`); }
  joinWaitlist(request: { doctorId: string; availableFrom: string; availableUntil: string }) {
    return this.http.post<WaitlistEntry>(`${this.base}/telecare/waitlist`, request);
  }
  offerWaitlistSlot(id: string, scheduledAt: string) {
    return this.http.post<WaitlistEntry>(`${this.base}/telecare/waitlist/${encodeURIComponent(id)}/offer`, { scheduledAt });
  }
  acceptWaitlistOffer(id: string) {
    return this.http.post<Consultation>(`${this.base}/telecare/waitlist/${encodeURIComponent(id)}/accept`, {});
  }
  cancelWaitlistEntry(id: string) {
    return this.http.delete<void>(`${this.base}/telecare/waitlist/${encodeURIComponent(id)}`);
  }
  devices() { return this.http.get<Device[]>(`${this.base}/telecare/devices`); }
  measurements() { return this.http.get<HealthMeasurement[]>(`${this.base}/telecare/measurements`); }
  prescriptions() { return this.http.get<Prescription[]>(`${this.base}/telecare/prescriptions`); }
  reports() { return this.http.get<MedicalReport[]>(`${this.base}/telecare/reports`); }
  analyses() { return this.http.get<AiAnalysis[]>(`${this.base}/telecare/analyses`); }
  createConsultation(request: { patientId: string; doctorId: string; scheduledAt: string }) {
    return this.http.post<string>(`${this.base}/telecare/consultations`, request);
  }
  consultation(id: string) { return this.http.get<Consultation>(`${this.base}/telecare/consultations/${encodeURIComponent(id)}`); }
  consultationAction(id: string, action: 'patient-confirmation' | 'doctor-confirmation' | 'start' | 'complete' | 'cancel', body: { notes?: string | null; reason?: string | null } = {}) {
    return this.http.post<void>(`${this.base}/telecare/consultations/${encodeURIComponent(id)}/${action}`, body);
  }
  agenda(id: string) { return this.http.get<AgendaItem[]>(`${this.base}/telecare/consultations/${encodeURIComponent(id)}/patient-agenda`); }
  saveAgenda(id: string, request: AgendaRequest, itemId?: string) {
    const url = `${this.base}/telecare/consultations/${encodeURIComponent(id)}/patient-agenda`;
    return itemId ? this.http.put<AgendaItem>(`${url}/${encodeURIComponent(itemId)}`, request) : this.http.post<AgendaItem>(url, request);
  }
  deleteAgenda(id: string, itemId: string) {
    return this.http.delete<void>(`${this.base}/telecare/consultations/${encodeURIComponent(id)}/patient-agenda/${encodeURIComponent(itemId)}`);
  }
  reviewAgenda(id: string, itemId: string, status: 'Discussed' | 'FollowUpNeeded', clinicianNote: string | null) {
    return this.http.post<AgendaItem>(`${this.base}/telecare/consultations/${encodeURIComponent(id)}/patient-agenda/${encodeURIComponent(itemId)}/review`, { status, clinicianNote });
  }
  chatMessages(consultationId: string, page: number) {
    return this.http.get<Page<ChatMessage>>(`${this.base}/telecare/chat-messages`, { params: { consultationId, page } });
  }
  sendMessage(consultationId: string, message: string) {
    return this.http.post<string>(`${this.base}/telecare/chat-messages`, { consultationId, message });
  }
  careTasks(page: number, pageSize = 50, filters: { status?: number; dueFromUtc?: string; dueToUtc?: string } = {}) {
    const params: Record<string, string | number> = { page, pageSize };
    if (filters.status !== undefined) params['status'] = filters.status;
    if (filters.dueFromUtc) params['dueFromUtc'] = filters.dueFromUtc;
    if (filters.dueToUtc) params['dueToUtc'] = filters.dueToUtc;
    return this.http.get<Page<CareActionItem>>(`${this.base}/care-action-items`, { params });
  }
  myCareTasks(page: number, pageSize = 50, status?: number) {
    const params: Record<string, string | number> = { page, pageSize };
    if (status !== undefined) params['status'] = status;
    return this.http.get<Page<CareActionItem>>(`${this.base}/care-action-items/mine`, { params });
  }
  overdueCareTasks() { return this.http.get<CareActionItem[]>(`${this.base}/care-action-items/overdue`); }
  dueSoonCareTasks() { return this.http.get<CareActionItem[]>(`${this.base}/care-action-items/due-soon`); }
  dueTodayCareTasks() { return this.http.get<CareActionItem[]>(`${this.base}/care-action-items/due-today`); }
  careTasksSummary() { return this.http.get<CareActionItemsSummary>(`${this.base}/care-action-items/summary`); }
  careTasksForPatient(patientId: string, page: number, pageSize = 50) {
    return this.http.get<Page<CareActionItem>>(`${this.base}/care-action-items/patients/${encodeURIComponent(patientId)}`, { params: { page, pageSize } });
  }
  careTasksForConference(conferenceId: string) {
    return this.http.get<CareActionItem[]>(`${this.base}/care-action-items/conferences/${encodeURIComponent(conferenceId)}`);
  }
  careTask(id: string) {
    return this.http.get<CareActionItem>(`${this.base}/care-action-items/${encodeURIComponent(id)}`);
  }
  updateCareTask(id: string, request: CareActionItemUpdate) {
    return this.http.put<CareActionItem>(`${this.base}/care-action-items/${encodeURIComponent(id)}`, request);
  }
  reassignCareTask(id: string, assignedDoctorId: string) {
    return this.http.put<CareActionItem>(`${this.base}/care-action-items/${encodeURIComponent(id)}/assignee`, { assignedDoctorId });
  }
  careTaskAction(id: string, action: 'start' | 'complete' | 'cancel') {
    return this.http.post<CareActionItem>(`${this.base}/care-action-items/${encodeURIComponent(id)}/${action}`, {});
  }
  notifications(read: boolean, page: number) {
    return this.http.get<Page<NotificationItem>>(`${this.base}/telecare/notifications/inbox/${read ? 'read' : 'unread'}`, { params: { page } });
  }
  markNotification(id: string, read: boolean) {
    return this.http.post<NotificationItem>(`${this.base}/telecare/notifications/inbox/${encodeURIComponent(id)}/${read ? 'read' : 'unread'}`, {});
  }
  markAllNotificationsRead() {
    return this.http.post<{ updatedCount: number }>(`${this.base}/telecare/notifications/inbox/read-all`, {});
  }
  notificationPreferences() {
    return this.http.get<NotificationPreferences>(`${this.base}/telecare/notifications/inbox/preferences`);
  }
  updateNotificationPreferences(preferences: NotificationPreferences) {
    return this.http.put<NotificationPreferences>(`${this.base}/telecare/notifications/inbox/preferences`, preferences);
  }
  symptoms(patientId: string, fromUtc: string, toUtc: string, page: number, pageSize = 50) {
    return this.http.get<Page<Symptom>>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/symptoms`, {
      params: { fromUtc, toUtc, page, pageSize }
    });
  }
  patientSymptomSummary(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<{
      patientId: string; fromUtc: string; toUtc: string; count: number;
      averageSeverity: number | null; mostFrequentSymptoms: { symptom: string; count: number }[]; disclaimer: string;
    }>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/symptoms/summary`, { params: { fromUtc, toUtc } });
  }
  patientHealthTimeline(patientId: string, fromUtc: string, toUtc: string, page: number, pageSize = 25) {
    return this.http.get<PatientHealthTimeline>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/health-timeline`, {
      params: { fromUtc, toUtc, page, pageSize }
    });
  }
  createSymptom(patientId: string, request: SymptomRequest) {
    return this.http.post<Symptom>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/symptoms`, request);
  }
  updateSymptom(patientId: string, id: string, request: SymptomRequest) {
    return this.http.put<Symptom>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/symptoms/${encodeURIComponent(id)}`, request);
  }
  deleteSymptom(patientId: string, id: string) {
    return this.http.delete<void>(`${this.base}/telecare/patients/${encodeURIComponent(patientId)}/symptoms/${encodeURIComponent(id)}`);
  }
}

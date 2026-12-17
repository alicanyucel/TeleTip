export interface DashboardSummary {
  asOfUtc: string;
  role: string;
  patientCount: number;
  upcomingConsultationCount: number;
  upcomingConferenceCount: number;
  openActionItemCount: number;
  overdueActionItemCount: number;
  activeEmergencyCount: number;
  recentActionItems: Array<{
    id: string;
    patientId: string;
    conferenceId: string;
    description: string;
    assignedDoctorId: string;
    dueAt: string | null;
    status: number;
  }>;
  recentConferences: Array<{
    id: string;
    patientId: string;
    title: string;
    scheduledAt: string;
    status: number;
    aiSummary: string | null;
  }>;
  activeEmergencies: Array<{
    id: string;
    patientId: string;
    status: number;
    latitude: number;
    longitude: number;
    createdAt: string;
    dispatchedAt: string | null;
    ambulanceId: string | null;
  }>;
}

export interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phoneNumber: string | null;
}

export interface PatientTimelineEvent {
  sourceId: string;
  sourceType: string;
  occurredAtUtc: string;
  summary: string;
  relatedConsultationId: string | null;
}

export interface PatientHealthTimeline {
  patientId: string;
  fromUtc: string;
  toUtc: string;
  page: number;
  pageSize: number;
  totalCount: number;
  totalCountIsComplete: boolean;
  sourceLimitReached: boolean;
  events: PatientTimelineEvent[];
  disclaimer: string;
}

export interface Doctor {
  id: string;
  firstName: string;
  lastName: string;
  specialization: string;
}

export interface Consultation {
  id: string;
  patientId: string;
  doctorId: string;
  scheduledAt: string;
  status: number;
}

export interface WaitlistEntry {
  id: string;
  patientId: string;
  doctorId: string;
  availableFromUtc: string;
  availableUntilUtc: string;
  status: number;
  offeredScheduledAtUtc: string | null;
  offerExpiresAtUtc: string | null;
}

export interface Device {
  id: string;
  name: string;
  serialNumber: string;
  type: number;
  isActive: boolean;
}

export interface HealthMeasurement {
  id: string;
  deviceId: string | null;
  type: number;
  value: number;
  unit: string;
  measuredAt: string;
}

export interface Prescription {
  id: string;
  doctorId: string;
  medicationName: string;
  dosage: string;
  instructions: string;
  issuedAt: string;
  expiresAt: string | null;
}

export interface MedicalReport {
  id: string;
  doctorId: string;
  title: string;
  content: string;
  issuedAt: string;
}

export interface AiAnalysis {
  id: string;
  type: number;
  analysisResult: string;
  riskScore: number | null;
  analyzedAt: string;
}

export interface NotificationItem {
  id: string;
  doctorId: string | null;
  type: number;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface Page<T> {
  page: number;
  pageSize: number;
  totalCount: number;
  items: T[];
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  smsEnabled: boolean;
}

export interface Symptom {
  id: string;
  symptom: string;
  severity: number;
  notes: string | null;
  reportedAtUtc: string;
}

export interface SymptomRequest {
  symptom: string;
  severity: number;
  notes: string | null;
  reportedAtUtc: string;
}

export interface AgendaItem {
  id: string;
  text: string;
  category: 'Question' | 'Symptom' | 'Goal';
  priority: 'Standard' | 'Important';
  status: 'Open' | 'Discussed' | 'FollowUpNeeded';
  clinicianNote: string | null;
}

export interface AgendaRequest {
  text: string;
  category: AgendaItem['category'];
  priority: AgendaItem['priority'];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  message: string;
  sentAt: string;
}

export interface CareActionItem {
  id: string;
  conferenceId: string;
  patientId: string;
  description: string;
  status: number;
  dueAt: string | null;
  createdByDoctorId: string;
  assignedDoctorId: string;
  completedAt: string | null;
}

export interface CareActionItemsSummary {
  statusCounts: { status: number; count: number }[];
  overdueOpenItems: number;
}

export interface CareActionItemUpdate {
  description: string;
  dueAtUtc: string | null;
}

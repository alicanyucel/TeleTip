import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { SKIP_NOT_FOUND_TOAST } from '../interceptors/auth.interceptor';

export interface TelecareMutationRequests {
  patients: { firstName: string; lastName: string; dateOfBirth: string; phoneNumber: string | null; email: string | null };
  doctors: { firstName: string; lastName: string; specialization: string; licenseNumber: string; phoneNumber: string | null; email: string | null };
  consultations: { scheduledAt: string };
  devices: { name: string; serialNumber: string; type: number };
  measurements: { type: number; value: number; unit: string; measuredAt: string; deviceId: string | null };
  prescriptions: { medicationName: string; dosage: string; instructions: string; expiresAt: string | null };
  reports: { title: string; content: string };
  analyses: { type: number; analysisResult: string; riskScore: number | null };
  notifications: { type: number; title: string; message: string };
  'chat-messages': { message: string };
}

export type TelecareMutationResource = keyof TelecareMutationRequests;
export type SignableDocument = 'prescriptions' | 'reports';

export interface DocumentSignature {
  documentId: string;
  documentType: string;
  signedByDoctorId: string | null;
  signedAtUtc: string | null;
  signatureHash: string | null;
  scopeWarning: string;
}

export interface DocumentSignatureVerification {
  isValid: boolean;
  message: string;
  signedByDoctorId: string | null;
  signedAtUtc: string | null;
}

export type PatientProfile = TelecareMutationRequests['patients'] & { id: string };
export type DoctorProfile = TelecareMutationRequests['doctors'] & { id: string };

@Injectable({ providedIn: 'root' })
export class TelecareMutationsService {
  constructor(private readonly http: HttpClient) {}

  patientProfile(id: string) {
    return this.http.get<PatientProfile>(this.url('patients', id), {
      context: new HttpContext().set(SKIP_NOT_FOUND_TOAST, true)
    });
  }
  doctorProfile(id: string) {
    return this.http.get<DoctorProfile>(this.url('doctors', id), {
      context: new HttpContext().set(SKIP_NOT_FOUND_TOAST, true)
    });
  }

  update<T extends TelecareMutationResource>(resource: T, id: string, request: TelecareMutationRequests[T]) {
    return this.http.put<void>(this.url(resource, id), request);
  }

  delete(resource: TelecareMutationResource, id: string) {
    return this.http.delete<void>(this.url(resource, id));
  }

  sign(resource: SignableDocument, id: string) {
    return this.http.post<DocumentSignature>(`${this.url(resource, id)}/sign`, {});
  }

  verifySignature(resource: SignableDocument, id: string) {
    return this.http.get<DocumentSignatureVerification>(`${this.url(resource, id)}/signature`);
  }

  reactivate(resource: 'patients' | 'doctors', id: string) {
    return this.http.post<PatientProfile | DoctorProfile>(`${this.url(resource, id)}/reactivate`, {});
  }

  private url(resource: TelecareMutationResource, id: string): string {
    return `${environment.apiUrl}/telecare/${resource}/${encodeURIComponent(id)}`;
  }
}

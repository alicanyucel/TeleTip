import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export type PrivacyRequestType = 'Access' | 'Correction' | 'Deletion';

export interface PrivacyRequest {
  id: string;
  type: PrivacyRequestType;
  details: string;
  status: string;
  createdAtUtc: string;
}

@Injectable({ providedIn: 'root' })
export class PrivacyService {
  private readonly base = `${environment.apiUrl}/privacy`;

  constructor(private readonly http: HttpClient) {}

  requests() {
    return this.http.get<PrivacyRequest[]>(`${this.base}/requests`);
  }

  submit(type: PrivacyRequestType, details: string) {
    const path = type === 'Deletion' ? 'deletion-requests' : 'requests';
    return this.http.post<PrivacyRequest>(`${this.base}/${path}`, { type, details });
  }

  exportData() {
    return this.http.get(`${this.base}/export`, { responseType: 'blob' });
  }
}

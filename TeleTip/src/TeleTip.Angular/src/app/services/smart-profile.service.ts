import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface SmartProfileSnapshot {
  id: string;
  ocrFieldsJson: string;
  emotionLabel: string | null;
  emotionScore: number | null;
  carbonFootprintKg: number;
  createdAt: string;
  hasIdentityImage: boolean;
  hasBiometricImage: boolean;
  imagesExpireAtUtc: string | null;
}

@Injectable({ providedIn: 'root' })
export class SmartProfileService {
  constructor(private readonly http: HttpClient) {}

  save(request: {
    ocrFields: Record<string, string>;
    emotionLabel: string | null;
    emotionScore: number | null;
    carbonFootprintKg: number;
    biometricsConsentGranted: boolean;
    imageStorageConsentGranted: boolean;
  }) {
    return this.http.post<SmartProfileSnapshot>(`${environment.apiUrl}/smart-profile/snapshots`, request);
  }

  storeImages(id: string, identityImage?: File, biometricImage?: File) {
    const formData = new FormData();
    if (identityImage) formData.append('identityImage', identityImage);
    if (biometricImage) formData.append('biometricImage', biometricImage);
    return this.http.post<SmartProfileSnapshot>(
      `${environment.apiUrl}/smart-profile/snapshots/${encodeURIComponent(id)}/images`,
      formData
    );
  }

  getImage(id: string, kind: 'identity' | 'biometric') {
    return this.http.get(
      `${environment.apiUrl}/smart-profile/snapshots/${encodeURIComponent(id)}/images/${kind}`,
      { responseType: 'blob' }
    );
  }

  list() {
    return this.http.get<SmartProfileSnapshot[]>(`${environment.apiUrl}/smart-profile/snapshots`);
  }

  delete(id: string) {
    return this.http.delete<void>(`${environment.apiUrl}/smart-profile/snapshots/${encodeURIComponent(id)}`);
  }
}

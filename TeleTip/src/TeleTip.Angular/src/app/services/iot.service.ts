import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { HealthMeasurement, Page } from '../models/telecare.model';

export interface IoTDevice {
  id: string;
  patientId: string;
  name: string;
  serialNumber: string;
  type: number;
  isActive: boolean;
}

export interface IoTDeviceDetails {
  name: string;
  serialNumber: string;
  type: number;
}

export interface IoTMeasurementRequest {
  type: number;
  value: number;
  unit: string;
  measuredAt: string;
}

@Injectable({ providedIn: 'root' })
export class IoTService {
  private readonly base = `${environment.apiUrl}/iot/devices`;
  constructor(private readonly http: HttpClient) {}

  list() { return this.http.get<IoTDevice[]>(this.base); }
  get(id: string) { return this.http.get<IoTDevice>(this.deviceUrl(id)); }
  create(request: IoTDeviceDetails & { patientId: string; deviceId?: string }) {
    return this.http.post<IoTDevice>(this.base, request);
  }
  update(id: string, request: IoTDeviceDetails) {
    return this.http.put<IoTDevice>(this.deviceUrl(id), request);
  }
  delete(id: string) { return this.http.delete<void>(this.deviceUrl(id)); }
  measurements(id: string, page: number, pageSize = 50) {
    return this.http.get<Page<HealthMeasurement>>(`${this.deviceUrl(id)}/measurements`, { params: { page, pageSize } });
  }
  measurement(id: string, measurementId: string) {
    return this.http.get<HealthMeasurement>(`${this.deviceUrl(id)}/measurements/${encodeURIComponent(measurementId)}`);
  }
  createMeasurement(id: string, request: IoTMeasurementRequest) {
    return this.http.post<HealthMeasurement>(`${this.deviceUrl(id)}/measurements`, request);
  }
  private deviceUrl(id: string): string { return `${this.base}/${encodeURIComponent(id)}`; }
}

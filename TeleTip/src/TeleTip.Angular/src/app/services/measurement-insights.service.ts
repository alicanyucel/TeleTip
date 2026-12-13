import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';
import { HealthMeasurement, Page } from '../models/telecare.model';

export interface MeasurementRange { fromUtc: string; toUtc: string }
export interface MeasurementSummaryRow { type: number; unit: string; count: number; average: number; minimum: number; maximum: number; firstAtUtc: string; lastAtUtc: string }
export interface MeasurementTrend { periodUtc: string; type: number; unit: string; count: number; average: number }
export interface MeasurementCalendarDay { dateUtc: string; type: number; unit: string; count: number; average: number; minimum: number; maximum: number }
export interface MeasurementCoverage { type: number; measurements: number; daysWithData: number; firstAtUtc: string; lastAtUtc: string }
export interface MeasurementTypeUnit { type: number; unit: string; count: number }
export interface MeasurementDevice { deviceId: string; count: number; lastMeasuredAtUtc: string }
export interface MeasurementExtrema { type: number; minimum: HealthMeasurement | null; maximum: HealthMeasurement | null }
export interface MeasurementVariability { type: number; sampleCount: number; average: number | null; standardDeviation: number | null; isCapped: boolean }
export interface MeasurementPeriod { fromUtc: string; toUtc: string; count: number; average: number | null }
export interface MeasurementComparison { type: number; firstPeriod: MeasurementPeriod; secondPeriod: MeasurementPeriod; disclaimer: string }

@Injectable({ providedIn: 'root' })
export class MeasurementInsightsService {
  constructor(private readonly http: HttpClient) {}
  private base(patientId: string): string { return `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}/measurement-insights`; }
  private params(range: MeasurementRange, type?: number): HttpParams {
    let params = new HttpParams().set('fromUtc', range.fromUtc).set('toUtc', range.toUtc);
    if (type !== undefined) params = params.set('type', type);
    return params;
  }
  latest(patientId: string) { return this.http.get<HealthMeasurement[]>(`${this.base(patientId)}/latest`); }
  latestByType(patientId: string, type: number) { return this.http.get<HealthMeasurement>(`${this.base(patientId)}/latest/${type}`); }
  range(patientId: string, range: MeasurementRange, page: number, type?: number) {
    return this.http.get<Page<HealthMeasurement>>(`${this.base(patientId)}/range`, { params: this.params(range, type).set('page', page) });
  }
  summary(patientId: string, range: MeasurementRange) {
    return this.http.get<{ types: MeasurementSummaryRow[]; disclaimer: string }>(`${this.base(patientId)}/summary`, { params: this.params(range) });
  }
  trends(patientId: string, range: MeasurementRange, bucket: 'daily' | 'weekly' | 'monthly', type?: number) {
    return this.http.get<MeasurementTrend[]>(`${this.base(patientId)}/trends/${bucket}`, { params: this.params(range, type) });
  }
  calendar(patientId: string, range: MeasurementRange, type?: number) {
    return this.http.get<MeasurementCalendarDay[]>(`${this.base(patientId)}/calendar`, { params: this.params(range, type) });
  }
  coverage(patientId: string, range: MeasurementRange) {
    return this.http.get<{ types: MeasurementCoverage[] }>(`${this.base(patientId)}/coverage`, { params: this.params(range) });
  }
  extrema(patientId: string, range: MeasurementRange, type: number) {
    return this.http.get<MeasurementExtrema>(`${this.base(patientId)}/extrema/${type}`, { params: this.params(range) });
  }
  variability(patientId: string, range: MeasurementRange, type: number) {
    return this.http.get<MeasurementVariability>(`${this.base(patientId)}/variability/${type}`, { params: this.params(range) });
  }
  compare(patientId: string, type: number, first: MeasurementRange, second: MeasurementRange) {
    const params = new HttpParams().set('type', type).set('firstFromUtc', first.fromUtc).set('firstToUtc', first.toUtc)
      .set('secondFromUtc', second.fromUtc).set('secondToUtc', second.toUtc);
    return this.http.get<MeasurementComparison>(`${this.base(patientId)}/compare`, { params });
  }
  devices(patientId: string) { return this.http.get<MeasurementDevice[]>(`${this.base(patientId)}/devices`); }
  deviceMeasurements(patientId: string, deviceId: string, page: number, range?: MeasurementRange) {
    const params = range ? this.params(range).set('page', page) : new HttpParams().set('page', page);
    return this.http.get<Page<HealthMeasurement>>(`${this.base(patientId)}/devices/${encodeURIComponent(deviceId)}`, { params });
  }
  types(patientId: string) { return this.http.get<MeasurementTypeUnit[]>(`${this.base(patientId)}/types`); }
  units(patientId: string, type: number) { return this.http.get<string[]>(`${this.base(patientId)}/units/${type}`); }
  today(patientId: string) { return this.http.get<HealthMeasurement[]>(`${this.base(patientId)}/today`); }
  recent(patientId: string, page: number, type?: number) {
    let params = new HttpParams().set('page', page);
    if (type !== undefined) params = params.set('type', type);
    return this.http.get<Page<HealthMeasurement>>(`${this.base(patientId)}/recent`, { params });
  }
}

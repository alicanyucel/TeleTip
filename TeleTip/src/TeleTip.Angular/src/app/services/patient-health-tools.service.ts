import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../environments/environment';

export interface PatientBaselineMetric {
  measurementType: number | string;
  unit: string;
  latestValue: number;
  latestMeasuredAtUtc: string;
  baselineSampleCount: number;
  baselineMedian: number | null;
  status: string;
}

export interface PatientBaseline {
  windowDays: number;
  dataLimitReached: boolean;
  disclaimer: string;
  metrics: PatientBaselineMetric[];
}

export interface MeasurementContinuityMetric {
  measurementType: number | string;
  unit: string;
  deviceId: string | null;
  measurementCount: number;
  typicalIntervalHours: number | null;
  longestObservedGapHours: number | null;
  possibleGapCount: number;
  status: string;
  possibleGaps: Array<{ fromUtc: string; toUtc: string; durationHours: number }>;
}

export interface MeasurementContinuity {
  windowDays: number;
  dataLimitReached: boolean;
  disclaimer: string;
  metrics: MeasurementContinuityMetric[];
}

export interface MeasurementIntegrity {
  dataLimitReached: boolean;
  disclaimer: string;
  report: {
    analyzedMeasurementCount: number;
    measurementsWithFindings: number;
    missingDeviceSourceCount: number;
    unknownDeviceCount: number;
    inactiveDeviceCount: number;
    futureTimestampCount: number;
    delayedIngestionCount: number;
    exactDuplicateCount: number;
    findings: Array<{
      measurementId: string;
      measurementType: number | string;
      measuredAtUtc: string;
      findingCodes: string[];
    }>;
  };
}

export interface DeviceAgreement {
  dataLimitReached: boolean;
  disclaimer: string;
  result: {
    measurementCount: number;
    measurementsWithoutDeviceId: number;
    comparedPairCount: number;
    analysisTruncated: boolean;
    metrics: Array<{
      measurementType: number | string;
      unit: string;
      comparedPairCount: number;
      medianAbsoluteDifference: number | null;
      maximumAbsoluteDifference: number | null;
      status: string;
    }>;
  };
}

@Injectable({ providedIn: 'root' })
export class PatientHealthToolsService {
  constructor(private readonly http: HttpClient) {}

  baseline(patientId: string, windowDays: number) {
    return this.http.get<PatientBaseline>(`${this.base(patientId)}/personal-baseline`, { params: { windowDays } });
  }
  continuity(patientId: string, windowDays: number) {
    return this.http.get<MeasurementContinuity>(`${this.base(patientId)}/measurement-continuity`, { params: { windowDays } });
  }
  integrity(patientId: string, fromUtc: string, toUtc: string) {
    return this.http.get<MeasurementIntegrity>(`${this.base(patientId)}/measurement-integrity`, { params: { fromUtc, toUtc } });
  }
  deviceAgreement(patientId: string, windowDays: number, matchWindowMinutes = 10) {
    return this.http.get<DeviceAgreement>(`${this.base(patientId)}/device-measurement-agreement`, { params: { windowDays, matchWindowMinutes } });
  }
  fhirBundle(patientId: string, fromUtc: string, toUtc: string) {
    const params = new HttpParams().set('fromUtc', fromUtc).set('toUtc', toUtc);
    return this.http.get(`${this.base(patientId)}/fhir-r4-bundle`, { params, responseType: 'blob' });
  }

  private base(patientId: string): string {
    return `${environment.apiUrl}/telecare/patients/${encodeURIComponent(patientId)}`;
  }
}

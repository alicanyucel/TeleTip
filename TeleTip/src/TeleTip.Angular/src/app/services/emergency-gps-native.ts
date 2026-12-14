import { registerPlugin } from '@capacitor/core';
import { InjectionToken } from '@angular/core';

export interface EmergencyGpsStatus {
  active: boolean;
  ambulanceId: string | null;
  message: string;
  lastSentAt: number;
}

export interface EmergencyGpsPlugin {
  requestTrackingPermissions(): Promise<{ granted: boolean }>;
  start(options: { ambulanceId: string; token: string; baseUrl: string }): Promise<void>;
  status(): Promise<EmergencyGpsStatus>;
  stop(options: { ambulanceId: string }): Promise<void>;
}

export const EmergencyGps = registerPlugin<EmergencyGpsPlugin>('EmergencyGps');
export const EMERGENCY_GPS = new InjectionToken<EmergencyGpsPlugin>('EmergencyGps', {
  providedIn: 'root', factory: () => EmergencyGps
});

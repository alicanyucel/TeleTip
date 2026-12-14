import { Capacitor } from '@capacitor/core';
import { environment } from '../environments/environment';

export function getHubUrl(name: string): string {
  const path = `/hubs/${name}`;
  return Capacitor.isNativePlatform() ? new URL(path, environment.apiUrl).toString() : path;
}

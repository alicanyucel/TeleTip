import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHubUrl } from './mobile-hub-url';
import { environment } from '../environments/environment';

describe('getHubUrl', () => {
  const originalApiUrl = environment.apiUrl;

  afterEach(() => {
    vi.restoreAllMocks();
    environment.apiUrl = originalApiUrl;
  });

  it('keeps relative hub URLs in the browser', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

    expect(getHubUrl('consultation')).toBe('/hubs/consultation');
  });

  it('uses the configured API host for native hub connections', () => {
    environment.apiUrl = 'https://api.teletip.example/api';
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);

    expect(getHubUrl('consultation')).toBe('https://api.teletip.example/hubs/consultation');
  });
});

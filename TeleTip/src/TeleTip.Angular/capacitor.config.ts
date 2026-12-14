import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.teletip.mobile',
  appName: 'TeleTip',
  webDir: 'dist/TeleTip.Angular/browser',
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;

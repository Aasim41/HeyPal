import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.heypal.app',
  appName: 'HeyPal',
  webDir: 'out',
  server: {
    androidScheme: 'https',
  },
};

export default config;

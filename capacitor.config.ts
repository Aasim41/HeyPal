import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vektorlabs.heypal',
  appName: 'HeyPal',
  webDir: 'out',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_heypal',
      iconColor: '#2A6B4F',
    },
  },
};

export default config;

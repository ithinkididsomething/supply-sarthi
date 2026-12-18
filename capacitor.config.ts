import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.supplysarthi.app',
  appName: 'Supply Sarthi',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      backgroundColor: '#0f172a',
      launchAutoHide: true,
    },
    StatusBar: {
      backgroundColor: '#0f172a',
      style: 'DARK',
    },
  },
};

export default config;

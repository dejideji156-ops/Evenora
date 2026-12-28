import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.evenora.app',
  appName: 'EVENORA',
  webDir: 'dist',
  server: {
    url: 'https://evenora-life-atlas.lovable.app',
    cleartext: false,
    allowNavigation: ['evenora-life-atlas.lovable.app'],
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#101827',
    },
    SplashScreen: {
      launchShowDuration: 1800,
      backgroundColor: '#101827',
      showSpinner: false,
    },
    Keyboard: {
      resize: 'native',
      style: 'DARK',
    },
  },
};

export default config;

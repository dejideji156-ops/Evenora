import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Preserve the application ID used by the previous Android build.
  appId: 'app.evenora.lifeatlas',
  appName: 'EVENORA',
  webDir: 'dist',
  // The hosted TanStack Start origin remains the authenticated backend for now.
  server: {
    url: 'https://evenora-life-atlas.lovable.app',
    cleartext: false,
    allowNavigation: ['evenora-life-atlas.lovable.app'],
  },
  plugins: {
    StatusBar: { style: 'DARK', backgroundColor: '#101827' },
    SplashScreen: { launchShowDuration: 1800, backgroundColor: '#101827', showSpinner: false },
    Keyboard: { resize: 'native', style: 'DARK' },
    LocalNotifications: { smallIcon: 'ic_stat_icon_config_sample', iconColor: '#101827' },
  },
};

export default config;

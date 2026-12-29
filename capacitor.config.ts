import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.evenora.lifeatlas",
  appName: "EVENORA",
  // Package the actual Vite/TanStack client output inside the Android app.
  // Do not point the WebView at a hosted website.
  webDir: "dist/client",
  plugins: {
    StatusBar: { style: "DARK", backgroundColor: "#101827" },
    SplashScreen: { launchShowDuration: 1800, backgroundColor: "#101827", showSpinner: false },
    Keyboard: { resize: "native", style: "DARK" },
    LocalNotifications: { smallIcon: "ic_stat_icon_config_sample", iconColor: "#101827" },
  },
};

export default config;

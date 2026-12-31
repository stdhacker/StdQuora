import type { CapacitorConfig } from "@capacitor/cli";
import { APP_CONFIG } from "@std-quora/shared";

const config: CapacitorConfig = {
  appId: APP_CONFIG.appId,
  appName: APP_CONFIG.name,
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#0a0e16",
  },
  plugins: {
    CapacitorHttp: {
      // Routes fetch() through Android native HttpURLConnection to avoid WebView CORS blocks
      enabled: true,
    },
    SystemBars: {
      style: "DARK",
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;

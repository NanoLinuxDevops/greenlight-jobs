import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  // Permanent once published on Google Play. Change before the first upload if needed.
  appId: 'com.greenlight.jobs',
  appName: 'Greenlight',
  webDir: 'dist',
  android: {
    // Production builds never load http:// content.
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#F8FAFC',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F8FAFC',
    },
  },
}

export default config

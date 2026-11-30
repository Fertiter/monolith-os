import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.monolith.discipline.os',
  appName: 'MONOLITH',
  webDir: 'dist',
  backgroundColor: '#09090B',
  plugins: {
    SystemBars: {
      style: 'DARK',
    },
  },
  android: {
    backgroundColor: '#09090B',
  },
};

export default config;

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.zhkas.app',
  appName: 'ZhKas',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#060A12',
  },
};

export default config;

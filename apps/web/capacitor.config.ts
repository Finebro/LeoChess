import type { CapacitorConfig } from '@capacitor/cli';

// The phone apps wrap the same web build (dist/). appId is the store identity: settle it before the first
// release to the App Store / Google Play, it cannot change afterwards.
const config: CapacitorConfig = {
  appId: 'com.finebro.sevenchess',
  appName: 'SevenChess',
  webDir: 'dist',
  backgroundColor: '#fbf7ef',
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
};

export default config;

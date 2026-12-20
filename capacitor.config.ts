import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = { appId: 'com.anivault.app', appName: 'AniVault', webDir: 'dist', backgroundColor: '#131315', plugins: { StatusBar: { overlaysWebView: true } } };
export default config;

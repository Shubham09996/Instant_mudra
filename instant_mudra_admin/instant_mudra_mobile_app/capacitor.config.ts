import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.friendlysalary.app',
  appName: 'FriendlySalary',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true,
    allowNavigation: ['admin.friendlysalary.com', 'friendlysalary.com', 'localhost']
  }
};

export default config;

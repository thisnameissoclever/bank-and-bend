export default {
  name: 'Bank & Bend',
  slug: 'bank-and-bend',
  version: '0.1.0',
  platforms: ['android', 'ios'],
  userInterfaceStyle: 'dark',
  extra: {
    androidMapsConfigured: Boolean(process.env.GOOGLE_MAPS_ANDROID_KEY),
    iosMapsConfigured: Boolean(process.env.GOOGLE_MAPS_IOS_KEY),
  },
  ios: {
    bundleIdentifier: 'com.bankandbend.app',
    supportsTablet: true,
  },
  android: {
    package: 'com.bankandbend.app',
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    ['react-native-maps', {
      androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY,
      iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY,
    }],
    ['expo-location', {
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      locationWhenInUsePermission: 'Show nearby fishing spots and estimate your drive.',
    }],
  ],
};

export default {
  name: 'Bank & Bend',
  slug: 'bank-and-bend',
  version: '0.1.0',
  userInterfaceStyle: 'dark',
  ios: {
    bundleIdentifier: 'com.bankandbend.app',
    supportsTablet: true,
  },
  android: {
    package: 'com.bankandbend.app',
  },
  plugins: [
    ['react-native-maps', {
      androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY,
      iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY,
    }],
  ],
};

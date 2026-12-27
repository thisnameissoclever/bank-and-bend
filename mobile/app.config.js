const VERSION = '0.1.0';

export default {
  name: 'Bank & Bend',
  slug: 'bank-and-bend',
  ...(process.env.EXPO_OWNER ? {owner: process.env.EXPO_OWNER} : {}),
  scheme: 'com.bankandbend.app',
  version: VERSION,
  runtimeVersion: VERSION,
  platforms: ['android', 'ios'],
  userInterfaceStyle: 'dark',
  icon: './assets/icon.png',
  extra: {
    androidMapsConfigured: Boolean(process.env.GOOGLE_MAPS_ANDROID_KEY),
    iosMapsConfigured: Boolean(process.env.GOOGLE_MAPS_IOS_KEY),
    eas: {
      projectId: 'aea61967-eacc-4c74-919c-b6b2211fc1f1',
    },
  },
  ios: {
    bundleIdentifier: 'com.bankandbend.app',
    buildNumber: '2',
    supportsTablet: true,
    usesAppleSignIn: true,
  },
  android: {
    package: 'com.bankandbend.app',
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon-foreground.png',
      backgroundColor: '#0E2125',
    },
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
    ],
  },
  plugins: [
    './plugins/with-catalog-inputs.cjs',
    'expo-background-task',
    'expo-apple-authentication',
    'expo-secure-store',
    'expo-notifications',
    ['expo-build-properties', {
      android: {
        // Android Room creates this database implementation through reflection.
        extraProguardRules: '-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }',
      },
    }],
    ['react-native-maps', {
      androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY,
      iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_IOS_KEY,
    }],
    ['expo-location', {
      locationAlwaysAndWhenInUsePermission: false,
      locationAlwaysPermission: false,
      locationWhenInUsePermission: 'Show nearby fishing spots and estimate your drive.',
    }],
    ['expo-image-picker', {
      photosPermission: 'Add fishing spot photos to your comments.',
      cameraPermission: 'Take fishing spot photos for your comments.',
      microphonePermission: false,
    }],
  ],
};

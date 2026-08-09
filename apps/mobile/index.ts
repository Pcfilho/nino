import * as Sentry from '@sentry/react-native';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    enableAutoSessionTracking: true,
  });
}

const { Platform } = require('react-native') as typeof import('react-native');
if (Platform.OS !== 'web') {
  try {
    const { initializeNinoAppCheck } = require('@/lib/appCheck') as typeof import('@/lib/appCheck');
    void initializeNinoAppCheck().catch(() => undefined);
  } catch {
  }
}

require('expo-router/entry');

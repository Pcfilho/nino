const { colors } = require('./src/constants/tokens.js');

function assertStoreCredentials() {
  if (process.env.APP_ENV !== 'store') return;

  const clerkPublishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!clerkPublishableKey?.startsWith('pk_live_')) {
    throw new Error(
      '[store credential gate] EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY must be a pk_live_ key when APP_ENV=store'
    );
  }

  const requiredVariables = [
    'EXPO_PUBLIC_RC_IOS',
    'EXPO_PUBLIC_RC_ANDROID',
    'EXPO_PUBLIC_POSTHOG_KEY',
    'EXPO_PUBLIC_POSTHOG_HOST',
    'GOOGLE_SERVICES_INFO_PLIST',
  ];
  for (const variable of requiredVariables) {
    if (!process.env[variable]?.trim()) {
      throw new Error(`[store credential gate] ${variable} is required when APP_ENV=store`);
    }
  }
}

const appCheckDebugToken =
  process.env.EAS_BUILD_PROFILE === 'development' || process.env.NODE_ENV === 'development'
    ? process.env.FIREBASE_APP_CHECK_DEBUG_TOKEN
    : undefined;

module.exports = ({ config }) => {
  assertStoreCredentials();

  return {
    ...config,
    ios: {
      ...config.ios,
      ...(process.env.GOOGLE_SERVICES_INFO_PLIST
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_INFO_PLIST }
        : {}),
    },
    android: {
      ...config.android,
      ...(process.env.GOOGLE_SERVICES_JSON
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
        : {}),
      adaptiveIcon: {
        ...config.android?.adaptiveIcon,
        backgroundColor: colors['brand-peach'],
      },
    },
    extra: {
      ...config.extra,
      ...(appCheckDebugToken ? { firebaseAppCheckDebugToken: appCheckDebugToken } : {}),
    },
    plugins: config.plugins?.map((plugin) => {
      if (
        plugin === '@sentry/react-native' &&
        process.env.SENTRY_ORG &&
        process.env.SENTRY_PROJECT
      ) {
        return [
          plugin,
          { organization: process.env.SENTRY_ORG, project: process.env.SENTRY_PROJECT },
        ];
      }
      if (!Array.isArray(plugin)) return plugin;
      const [name, options = {}] = plugin;
      if (name === 'expo-splash-screen') {
        return [name, { ...options, backgroundColor: colors.background }];
      }
      if (name === 'expo-notifications') {
        return [name, { ...options, color: colors.primary }];
      }
      return plugin;
    }),
  };
};

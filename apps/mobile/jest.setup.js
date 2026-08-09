jest.spyOn(console, 'warn').mockImplementation(() => {});

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

require('react-native-reanimated').setUpTests();

process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ??= 'pk_test_jest';

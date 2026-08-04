/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  resolver: 'react-native-worklets/jest/resolver.js',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testMatch: ['<rootDir>/src/**/*.test.{ts,tsx}'],
  moduleNameMapper: {
    '\\.css$': '<rootDir>/jest.css-stub.js',
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    // #373: expo-router e standard-navigation entraram na lista — o teste de navegação da
    // Saúde usa `expo-router/testing-library` (renderRouter) com o expo-router DE VERDADE (não
    // mockado), pra provar o grafo de rotas real; sem os dois aqui, o import de `expo-router`
    // falha ao tentar transformar TS/ESM que vem sem build em node_modules (mesmo default do
    // preset `jest-expo`, só nunca precisado neste repo até agora).
    'node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|nativewind|react-native-css-interop|react-native-reanimated|react-native-worklets|react-native-gesture-handler|posthog-react-native|@tanstack/.*|standard-navigation))',
  ],
};

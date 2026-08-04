// Silencia warnings ruidosos nos testes.
jest.spyOn(console, 'warn').mockImplementation(() => {});

// AsyncStorage v2 (versão do SDK 56, alinhada no fix do #276) não expõe NativeModule em
// ambiente de teste — mock oficial da lib, requerido a partir do downgrade 3.x → 2.x.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Setup oficial do react-native-reanimated p/ Jest (docs da lib) — precisa do resolver do
// react-native-worklets em jest.config.js (evita a parte .native.ts, não inicializada em
// ambiente de teste) pra não quebrar componentes com useSharedValue/useAnimatedStyle
// (Button, BottomSheet, SingleReveal).
require('react-native-reanimated').setUpTests();

// Simula o instância Clerk já configurada (#149) — estado esperado assim que o Paulo cumprir o
// gate do PR #145 (criar as instâncias dev/production). Sem isso, todo teste do CTA/sheet de
// signup pós-reveal precisaria reimportar capture.tsx via jest.resetModules() só pra isso.
process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ??= 'pk_test_jest';

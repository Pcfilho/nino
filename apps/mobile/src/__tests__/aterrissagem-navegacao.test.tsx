jest.mock('@expo-google-fonts/nunito-sans', () => ({
  NunitoSans_400Regular: 'NunitoSans_400Regular',
  NunitoSans_600SemiBold: 'NunitoSans_600SemiBold',
  NunitoSans_700Bold: 'NunitoSans_700Bold',
}));
jest.mock('@expo-google-fonts/quicksand', () => ({
  Quicksand_600SemiBold: 'Quicksand_600SemiBold',
  Quicksand_700Bold: 'Quicksand_700Bold',
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => undefined),
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GestureHandlerRootView: View };
});
jest.mock('@/providers/AppProviders', () => ({
  AppProviders: ({ children }: { children: import('react').ReactNode }) => children,
}));
jest.mock('@/screens/ErrorBoundary', () => ({ ErrorBoundary: () => null }));

const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => null }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

const mockPetProfile: { isSuccess: boolean; isLoading: boolean; data: { id: string } | null } = {
  isSuccess: true,
  isLoading: false,
  data: { id: 'pet-1' },
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockPetProfile,
  petProfileKeys: { current: () => ['pet'], detail: () => ['pet', 'detail'] },
}));

const mockAnonReturn: { resolving: boolean; destination: string } = {
  resolving: false,
  destination: '/anon-home',
};
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: () => mockAnonReturn,
  resolveAnonReturnDestination: async () => mockAnonReturn.destination,
}));

import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router as expoRouter } from 'expo-router';

import '@/i18n';

import * as RootLayout from '@/app/_layout';
import * as IndexRoute from '@/app/index';
import * as TabsLayout from '@/app/(tabs)/_layout';
import * as HojeLayout from '@/app/(tabs)/(hoje)/_layout';

function makeStub(testID: string) {
  return function Stub() {
    const { Text } = require('react-native');
    return <Text testID={testID}>{testID}</Text>;
  };
}

function routes() {
  return {
    _layout: RootLayout,
    index: IndexRoute,
    'anon-home': makeStub('anon-home-stub'),
    capture: makeStub('capture-stub'),
    onboarding: makeStub('onboarding-stub'),
    plan: makeStub('plan-stub'),
    '(tabs)/_layout': TabsLayout,
    '(tabs)/(hoje)/_layout': HojeLayout,
    '(tabs)/(hoje)/daily-digest': makeStub('daily-digest-stub'),
    '(tabs)/(hoje)/nino-evolution': makeStub('nino-evolution-stub'),
    '(tabs)/(health)/_layout': makeStub('health-layout-stub'),
    '(tabs)/(health)/health': makeStub('health-stub'),
    '(tabs)/(dr-pet)/_layout': makeStub('dr-pet-layout-stub'),
    '(tabs)/(dr-pet)/dr-pet': makeStub('dr-pet-stub'),
    '(tabs)/(pet-profile)/_layout': makeStub('pet-profile-layout-stub'),
    '(tabs)/(pet-profile)/pet-profile': makeStub('pet-profile-stub'),
  };
}

describe('o fecho do funil aterrissa de verdade (#375)', () => {
  beforeEach(() => {
    mockAuthState.user = { id: 'user-375' };
    mockAuthState.loading = false;
    mockPetProfile.isSuccess = true;
    mockPetProfile.isLoading = false;
    mockPetProfile.data = { id: 'pet-1' };
    mockAnonReturn.resolving = false;
    mockAnonReturn.destination = '/anon-home';
  });

  it('do funil, o tutor com pet chega dentro da tab Hoje, com o shell', async () => {
    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(screen.getByTestId('daily-digest-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', 'daily-digest']);
  });

  it('o anônimo que fecha o plano vai pra casa dele, sem passar pelo shell', async () => {
    mockAuthState.user = null;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(screen.getByTestId('anon-home-stub')).toBeTruthy();
    expect(router.getPathname()).toBe('/anon-home');
    expect(screen.queryByTestId('daily-digest-stub')).toBeNull();
  });

  it('anônimo com destino /capture não ricocheteia pelo shell', async () => {
    mockAuthState.user = null;
    mockPetProfile.data = null;
    mockAnonReturn.destination = '/capture';

    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(router.getPathname()).toBe('/capture');
    expect(screen.queryByTestId('daily-digest-stub')).toBeNull();
  });

  it('o anônimo nunca fica parado numa rota do shell enquanto o device é lido', async () => {
    mockAuthState.user = null;
    mockPetProfile.data = null;
    mockAnonReturn.resolving = true;

    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(router.getSegments()).not.toContain('(tabs)');
    expect(router.getPathname()).not.toBe('/daily-digest');
  });

  it('o autenticado SEM pet não aterrissa numa casa sem morador', async () => {
    mockPetProfile.data = null;
    mockAnonReturn.destination = '/anon-home';

    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(screen.queryByTestId('daily-digest-stub')).toBeNull();
    expect(router.getPathname()).toBe('/anon-home');
  });
});

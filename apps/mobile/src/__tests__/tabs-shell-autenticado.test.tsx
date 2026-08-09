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

const mockAnonReturn: { resolving: boolean; destination: string } = {
  resolving: false,
  destination: '/onboarding',
};
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (enabled?: boolean) => {
    mockAnonReturnCalls.push(enabled !== false);
    return mockAnonReturn;
  },
  resolveAnonReturnDestination: async () => mockAnonReturn.destination,
}));
const mockAnonReturnCalls: boolean[] = [];

import { renderRouter, screen } from 'expo-router/testing-library';

import '@/i18n';

import * as RootLayout from '@/app/_layout';
import * as TabsLayout from '@/app/(tabs)/_layout';
import * as HealthLayout from '@/app/(tabs)/(health)/_layout';
import * as PetProfileLayout from '@/app/(tabs)/(pet-profile)/_layout';

function makeStub(testID: string) {
  return function Stub() {
    const { Text } = require('react-native');
    return <Text testID={testID}>{testID}</Text>;
  };
}

function routes() {
  return {
    _layout: RootLayout,
    index: makeStub('index-stub'),
    'anon-home': makeStub('anon-home-stub'),
    capture: makeStub('capture-stub'),
    'nino-interview': makeStub('nino-interview-stub'),
    onboarding: makeStub('onboarding-stub'),
    paywall: makeStub('paywall-stub'),
    'permission-warmup': makeStub('permission-warmup-stub'),
    plan: makeStub('plan-stub'),
    'share-format': makeStub('share-format-stub'),
    'sign-up': makeStub('sign-up-stub'),
    '(tabs)/_layout': TabsLayout,
    '(tabs)/(dr-pet)/_layout': makeStub('dr-pet-layout-stub'),
    '(tabs)/(dr-pet)/dr-pet': makeStub('dr-pet-stub'),
    '(tabs)/(pet-profile)/_layout': PetProfileLayout,
    '(tabs)/(pet-profile)/pet-profile': makeStub('pet-profile-stub'),
    '(tabs)/(pet-profile)/pet-health-export': makeStub('pet-health-export-stub'),
    '(tabs)/(pet-profile)/pet-share': makeStub('pet-share-stub'),
    '(tabs)/(pet-profile)/settings': makeStub('settings-stub'),
    '(tabs)/(hoje)/_layout': makeStub('hoje-layout-stub'),
    '(tabs)/(hoje)/daily-digest': makeStub('daily-digest-stub'),
    '(tabs)/(hoje)/nino-evolution': makeStub('nino-evolution-stub'),
    '(tabs)/(health)/_layout': HealthLayout,
    '(tabs)/(health)/health': makeStub('health-stub'),
    '(tabs)/(health)/vaccinations': makeStub('vaccinations-stub'),
    '(tabs)/(health)/medications': makeStub('medications-stub'),
    '(tabs)/(health)/weights': makeStub('weights-stub'),
    '(tabs)/(health)/diets': makeStub('diets-stub'),
    '(tabs)/(health)/medical-history': makeStub('medical-history-stub'),
  };
}

describe('shell de tabs é área autenticada (#374)', () => {
  beforeEach(() => {
    mockAuthState.user = null;
    mockAuthState.loading = false;
    mockAnonReturn.resolving = false;
    mockAnonReturn.destination = '/onboarding';
    mockAnonReturnCalls.length = 0;
  });

  it.each([
    ['/medical-history', 'medical-history-stub'],
    ['/pet-health-export', 'pet-health-export-stub'],
    ['/daily-digest', 'daily-digest-stub'],
    ['/dr-pet', 'dr-pet-stub'],
  ])('deep link %s sem sessão termina no funil, não numa tela vazia', async (url, stub) => {
    const router = renderRouter(routes(), { initialUrl: url });
    await router;

    expect(screen.queryByTestId(stub)).toBeNull();
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.getByTestId('onboarding-stub')).toBeTruthy();
  });

  it('o anônimo com cartoon no device vai para a casa, não para o welcome (não regride o #347)', async () => {
    mockAnonReturn.destination = '/anon-home';

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(router.getPathname()).toBe('/anon-home');
    expect(screen.getByTestId('anon-home-stub')).toBeTruthy();
    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
  });

  it('sessão ainda carregando não expulsa ninguém: não monta a tela nem redireciona', async () => {
    mockAuthState.loading = true;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(router.getPathname()).toBe('/medical-history');
  });

  it('leitura do device ainda em curso não pisca o welcome', async () => {
    mockAnonReturn.resolving = true;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
  });

  it('com sessão, a rota profunda do shell monta normalmente', async () => {
    mockAuthState.user = { id: 'user-374' };

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.getByTestId('medical-history-stub')).toBeTruthy();
    expect(router.getPathname()).toBe('/medical-history');
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'medical-history']);
  });

  it('usuário com sessão não paga a varredura do device', async () => {
    mockAuthState.user = { id: 'user-374' };

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(mockAnonReturnCalls.length).toBeGreaterThan(0);
    expect(mockAnonReturnCalls.every((enabled) => enabled === false)).toBe(true);
  });

  it('nem durante o carregamento da sessão a varredura é ligada', async () => {
    mockAuthState.loading = true;
    mockAuthState.user = null;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(mockAnonReturnCalls.length).toBeGreaterThan(0);
    expect(mockAnonReturnCalls.every((enabled) => enabled === false)).toBe(true);
  });
});

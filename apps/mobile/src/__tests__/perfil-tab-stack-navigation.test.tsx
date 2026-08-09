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
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GestureHandlerRootView: View };
});
jest.mock('@/providers/AppProviders', () => ({
  AppProviders: ({ children }: { children: import('react').ReactNode }) => children,
}));
jest.mock('@/screens/ErrorBoundary', () => ({ ErrorBoundary: () => null }));
const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: { id: 'user-373' },
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => 'token-373' }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router as expoRouter } from 'expo-router';
import { Text } from 'react-native';

import '@/i18n';

import * as RootLayout from '@/app/_layout';
import * as TabsLayout from '@/app/(tabs)/_layout';
import * as PetProfileLayout from '@/app/(tabs)/(pet-profile)/_layout';

function makeStub(testID: string) {
  return function Stub() {
    return <Text testID={testID}>{testID}</Text>;
  };
}

function routeMap() {
  return {
    _layout: RootLayout,
    index: makeStub('index-stub'),
    'anon-home': makeStub('anon-home-stub'),
    capture: makeStub('capture-stub'),
    'nino-interview': makeStub('nino-interview-stub'),
    onboarding: makeStub('onboarding-stub'),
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
    '(tabs)/(pet-profile)/pet-profile-form': makeStub('pet-profile-form-stub'),
    '(tabs)/(pet-profile)/paywall': makeStub('paywall-stub'),
    '(tabs)/(hoje)/_layout': makeStub('hoje-layout-stub'),
    '(tabs)/(hoje)/daily-digest': makeStub('daily-digest-stub'),
    '(tabs)/(hoje)/nino-evolution': makeStub('nino-evolution-stub'),
    '(tabs)/(health)/_layout': makeStub('health-layout-stub'),
    '(tabs)/(health)/health': makeStub('health-stub'),
    '(tabs)/(health)/vaccinations': makeStub('vaccinations-stub'),
    '(tabs)/(health)/medications': makeStub('medications-stub'),
    '(tabs)/(health)/weights': makeStub('weights-stub'),
    '(tabs)/(health)/diets': makeStub('diets-stub'),
    '(tabs)/(health)/medical-history': makeStub('medical-history-stub'),
  };
}

describe('Perfil → cadastro do pet → voltar (#404 regra 1 — push dentro do stack da tab)', () => {
  it('empurra pet-profile-form DENTRO do stack de Perfil, e back devolve o perfil de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/pet-profile' });
    await router;

    expect(screen.getByTestId('pet-profile-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'pet-profile']);

    await act(() => expoRouter.push('/pet-profile-form'));
    expect(screen.getByTestId('pet-profile-form-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'pet-profile-form']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/pet-profile');
    expect(screen.getByTestId('pet-profile-stub')).toBeTruthy();
  });
});

describe('Perfil → paywall → voltar (#502 — o paywall é push dentro da tab)', () => {
  it('empurra o paywall DENTRO do stack de Perfil, e o back devolve o perfil de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/pet-profile' });
    await router;

    await act(() => expoRouter.push({ pathname: '/paywall', params: { source: 'pet_profile' } }));

    expect(screen.getByTestId('paywall-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'paywall']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/pet-profile');
  });
});

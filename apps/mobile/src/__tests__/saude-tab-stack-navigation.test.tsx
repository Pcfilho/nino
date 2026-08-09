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
import * as HealthLayout from '@/app/(tabs)/(health)/_layout';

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
    paywall: makeStub('paywall-stub'),
    'permission-warmup': makeStub('permission-warmup-stub'),
    plan: makeStub('plan-stub'),
    'share-format': makeStub('share-format-stub'),
    'sign-up': makeStub('sign-up-stub'),
    '(tabs)/_layout': TabsLayout,
    '(tabs)/(dr-pet)/_layout': makeStub('dr-pet-layout-stub'),
    '(tabs)/(dr-pet)/dr-pet': makeStub('dr-pet-stub'),
    '(tabs)/(pet-profile)/_layout': makeStub('pet-profile-layout-stub'),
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
    '(tabs)/(health)/weight-entry': makeStub('weight-entry-stub'),
    '(tabs)/(health)/medical-record': makeStub('medical-record-stub'),
    '(tabs)/(health)/immunization': makeStub('immunization-stub'),
    '(tabs)/(health)/diet-plan': makeStub('diet-plan-stub'),
    '(tabs)/(health)/medication-treatment': makeStub('medication-treatment-stub'),
  };
}

describe('Saúde → Vacinas → voltar (#373 — push dentro do stack da tab, não do Stack raiz)', () => {
  it('empurra vaccinations dentro do stack de Saúde e back devolve à raiz da tab, não expulsa do shell', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/health' });
    await router;

    expect(screen.getByTestId('health-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'health']);

    await act(() => expoRouter.push('/vaccinations'));
    expect(screen.getByTestId('vaccinations-stub')).toBeTruthy();
    expect(router.getPathname()).toBe('/vaccinations');
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'vaccinations']);

    expect(expoRouter.canGoBack()).toBe(true);
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/health');
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'health']);
    expect(screen.getByTestId('health-stub')).toBeTruthy();
  });

  it('empurra weight-entry e medical-record DENTRO do stack de Saúde, e back devolve a lista de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/weights' });
    await router;

    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'weights']);

    await act(() => expoRouter.push({ pathname: '/weight-entry', params: { petId: 'pet-1' } }));
    expect(screen.getByTestId('weight-entry-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'weight-entry']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/weights');
    expect(screen.getByTestId('weights-stub')).toBeTruthy();

    await act(() => expoRouter.push('/medical-history'));
    await act(() => expoRouter.push({ pathname: '/medical-record', params: { petId: 'pet-1' } }));
    expect(screen.getByTestId('medical-record-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'medical-record']);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/medical-history');
    expect(screen.getByTestId('medical-history-stub')).toBeTruthy();
  });

  it('empurra immunization DENTRO do stack de Saúde, e back devolve a carteira de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/vaccinations' });
    await router;

    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'vaccinations']);

    await act(() =>
      expoRouter.push({
        pathname: '/immunization',
        params: { petId: 'pet-1', coreVaccineKey: 'dog_polyvalent' },
      })
    );
    expect(screen.getByTestId('immunization-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'immunization']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/vaccinations');
    expect(screen.getByTestId('vaccinations-stub')).toBeTruthy();
  });

  it('empurra diet-plan DENTRO do stack de Saúde, e back devolve a lista de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/diets' });
    await router;

    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'diets']);

    await act(() =>
      expoRouter.push({ pathname: '/diet-plan', params: { petId: 'pet-1', id: 'diet-1' } })
    );
    expect(screen.getByTestId('diet-plan-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'diet-plan']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/diets');
    expect(screen.getByTestId('diets-stub')).toBeTruthy();
  });

  it('empurra medication-treatment DENTRO do stack de Saúde, e back devolve a agenda de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/medications' });
    await router;

    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'medications']);

    await act(() =>
      expoRouter.push({
        pathname: '/medication-treatment',
        params: { petId: 'pet-1', id: 'medication-1' },
      })
    );
    expect(screen.getByTestId('medication-treatment-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'medication-treatment']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/medications');
    expect(screen.getByTestId('medications-stub')).toBeTruthy();
  });
});

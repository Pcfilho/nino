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

jest.mock('@/screens/NinoInterview', () => {
  const { Text } = require('react-native');
  return {
    NinoInterviewScreen: () => <Text testID="nino-interview-screen">entrevista</Text>,
  };
});

const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => null }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

const mockPetProfile: {
  isSuccess: boolean;
  isError: boolean;
  isLoading: boolean;
  data: { id: string } | null;
} = {
  isSuccess: true,
  isError: false,
  isLoading: false,
  data: { id: 'pet-1' },
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockPetProfile,
}));

const mockAnonReturn: { resolving: boolean; destination: string } = {
  resolving: false,
  destination: '/onboarding',
};
const mockAnonReturnCalls: boolean[] = [];
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (enabled?: boolean) => {
    mockAnonReturnCalls.push(enabled !== false);
    return mockAnonReturn;
  },
  resolveAnonReturnDestination: async () => mockAnonReturn.destination,
}));

import { renderRouter, screen } from 'expo-router/testing-library';

import '@/i18n';

import * as RootLayout from '@/app/_layout';
import * as InterviewRoute from '@/app/nino-interview';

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
    onboarding: makeStub('onboarding-stub'),
    'nino-interview': InterviewRoute,
  };
}

describe('a entrevista do Nino exige sessão (#479) e pet (#485)', () => {
  beforeEach(() => {
    mockAuthState.user = null;
    mockAuthState.loading = false;
    mockAnonReturn.resolving = false;
    mockAnonReturn.destination = '/onboarding';
    mockAnonReturnCalls.length = 0;
    mockPetProfile.isSuccess = true;
    mockPetProfile.isError = false;
    mockPetProfile.isLoading = false;
    mockPetProfile.data = { id: 'pet-1' };
  });

  it('deep link sem sessão não abre a entrevista: termina no funil', async () => {
    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.getByTestId('onboarding-stub')).toBeTruthy();
  });

  it('o anônimo com cartoon no device vai para a casa, não para o welcome', async () => {
    mockAnonReturn.destination = '/anon-home';

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    expect(router.getPathname()).toBe('/anon-home');
  });

  it('sessão ainda carregando não expulsa quem acabou de se cadastrar', async () => {
    mockAuthState.loading = true;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(router.getPathname()).toBe('/nino-interview');
  });

  it('leitura do device em curso não pisca o welcome', async () => {
    mockAnonReturn.resolving = true;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
  });

  it('com sessão, a entrevista abre normalmente', async () => {
    mockAuthState.user = { id: 'user-479' };

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.getByTestId('nino-interview-screen')).toBeTruthy();
    expect(router.getPathname()).toBe('/nino-interview');
  });

  it('autenticado SEM pet não abre a entrevista: volta pro portão, que sabe onde o pet nasce', async () => {
    mockAuthState.user = { id: 'user-485' };
    mockPetProfile.isSuccess = true;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    expect(router.getPathname()).toBe('/');
    expect(screen.getByTestId('index-stub')).toBeTruthy();
  });

  it('perfil ainda CARREGANDO não expulsa: é o caminho real, logo depois do seed', async () => {
    mockAuthState.user = { id: 'user-485' };
    mockPetProfile.isSuccess = false;
    mockPetProfile.isLoading = true;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.getByTestId('nino-interview-screen')).toBeTruthy();
    expect(router.getPathname()).toBe('/nino-interview');
  });

  it('ERRO ao ler o perfil não expulsa: "não sei" não é "não tem pet"', async () => {
    mockAuthState.user = { id: 'user-485' };
    mockPetProfile.isSuccess = false;
    mockPetProfile.isError = true;
    mockPetProfile.isLoading = false;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.getByTestId('nino-interview-screen')).toBeTruthy();
  });

  it.each([
    ['com sessão', { user: { id: 'user-479' }, loading: false }],
    ['durante o carregamento', { user: null, loading: true }],
  ])('%s a varredura do device fica desligada', async (_label, state) => {
    mockAuthState.user = state.user;
    mockAuthState.loading = state.loading;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(mockAnonReturnCalls.length).toBeGreaterThan(0);
    expect(mockAnonReturnCalls.every((enabled) => enabled === false)).toBe(true);
  });
});

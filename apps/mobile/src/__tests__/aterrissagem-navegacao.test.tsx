// ============================================================================================
// #375 · A ATERRISSAGEM, MEDIDA COM O ROUTER DE VERDADE.
//
// Por que este arquivo existe, e ele nasceu de um BLOQUEANTE do review: as cercas de comportamento
// do fecho do funil (`screens/Plan/index.test.tsx`, `capture.test.tsx`) mockam o `expo-router`
// inteiro. Elas provam que a tela CHAMA `router.replace` com a string certa — e é só isso. Nenhuma
// delas pode ver o que acontece DEPOIS da chamada, e é depois da chamada que mora o guard do #374.
//
// O defeito que passou por elas: `/plan` é, na prática, uma rota ANÔNIMA (o `reveal-plan-cta`
// renderiza sem consultar sessão, e o autenticado já foi levado pra entrevista). Mandar esse CTA
// direto pra `/daily-digest` jogava o tutor contra o guard do shell — frame em branco e despejo —
// no pico emocional do funil. Router mockado é cego para isso POR CONSTRUÇÃO.
//
// Aqui o router é real (`renderRouter`, mesmo harness do #374/#479) e os `_layout` são os módulos
// do app, guard incluído. É a única forma de a afirmação "o funil aterrissa em Hoje" ser sobre o
// funil, e não sobre uma string.
// ============================================================================================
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
    // O PORTÃO é o módulo REAL: é ele quem decide, e o PR passou a delegar a ele.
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

  // A afirmação central da issue, agora medida ponta a ponta em vez de suposta: sair do Stack RAIZ
  // e chegar DENTRO do grupo da tab. `getSegments` é o que prova que a barra de tabs veio junto —
  // um `/daily-digest` que resolvesse fora de `(tabs)` daria a tela sem shell.
  it('do funil, o tutor com pet chega dentro da tab Hoje, com o shell', async () => {
    const router = renderRouter(routes(), { initialUrl: '/plan' });
    await router;

    await act(() => expoRouter.replace('/'));

    expect(screen.getByTestId('daily-digest-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', 'daily-digest']);
  });

  // O BLOQUEANTE, virado cerca. `/plan` é alcançável por quem RECUSOU o signup, e mandá-lo pro
  // shell o joga contra o guard do #374. Antes desta correção o teste abaixo terminaria em
  // `/anon-home` depois de um frame em branco — só que passando pelo shell, que é o que o tutor
  // veria piscar. Agora ele nem encosta lá.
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

  // A borda que era LAÇO: com o save local falho, o destino anônimo é `/capture`. Antes, "Continuar"
  // devolvia o tutor ao reveal de onde ele veio, via shell. O portão continua mandando pra captura
  // — isso é o #347 e está certo — mas sem o ricochete pelo shell no meio.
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

  // A CERCA QUE DISTINGUE, e ela existe porque as três de cima NÃO distinguem — descobri isso
  // mutando: com o destino direto `/daily-digest`, o anônimo acaba em `/anon-home` do mesmo jeito,
  // porque o guard do #374 o expulsa. O ESTADO FINAL é idêntico; o que muda é o caminho, e é no
  // caminho que está o defeito (o tutor entra no shell autenticado e é despejado de lá).
  //
  // Para tornar a diferença observável, esta congela a leitura do device em `resolving`. Aí o
  // guard devolve `null` e a rota ATUAL fica parada onde o `replace` a pôs: com o destino direto,
  // ela para numa rota DO SHELL, que é o frame em branco dentro da área autenticada; com o portão,
  // ela para em `/`, que é neutro. A asserção é sobre isso, não sobre o destino.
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

  // O caso 2b do review: "autenticado" não implica "tem pet". O órfão cairia num digest com
  // `petId` vazio, onde nenhum dos quatro estados renderiza — título, mascote, e nada pra fazer.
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

// ============================================================================================
// #374 · O SHELL DE TABS É ÁREA AUTENTICADA.
//
// O buraco que isto fecha: o app não tinha NENHUMA rota protegida. A única checagem de sessão
// vivia em `app/index.tsx` e só roda na rota `/`; como `app.json` declara `"scheme": "nino"`,
// qualquer rota do shell abria por deep link `nino://<rota>` sem passar por ela. O tutor sem
// conta caía numa tela VAZIA E MUDA — as queries se auto-desabilitam sem usuário, então nada
// carregava, e nenhuma das quatro tabs tem CTA de login para explicar o porquê.
//
// POR QUE ESTE TESTE USA O ROUTER DE VERDADE (`renderRouter`) E NÃO RENDERIZA O `_layout`
// SOZINHO. A afirmação da issue é sobre DEEP LINK: "abrir `nino://medical-history` sem sessão
// termina no funil". Montar só o layout e ver um `<Redirect>` provaria que o componente tem um
// redirect — não que a rota profunda passa por ele. O que faz a cerca valer é justamente a
// cadeia de layouts que o router monta antes da tela, e ela só existe no router real. Mesmo
// harness do `saude-tab-stack-navigation.test.tsx` (#373): os `_layout` sob teste são os módulos
// REAIS do app; toda tela de conteúdo vira stub, porque o que se audita aqui é o GRAFO.
//
// Reverta o guard em `(tabs)/_layout.tsx` para ver estes testes ficarem vermelhos.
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

// A sessão é MUTÁVEL, e isto é o ponto do arquivo, não conveniência. Um mock que devolvesse uma
// sessão congelada apagaria a dependência junto com o defeito (docs/agents/cercas-de-teste.md):
// o guard existe justamente para se comportar DIFERENTE conforme o estado da sessão, e as três
// situações que importam (carregando / anônimo / autenticado) são estados no TEMPO. Com o mock
// mutável, cada teste escolhe a sua e o mesmo guard é exercitado de verdade.
const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => null }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

// O destino do anônimo também é mutável: a #347 decidiu que quem tem cartoon no device vai para
// a CASA, não para o welcome, e o guard delega essa escolha a `useAnonReturn`. Congelar em
// `/onboarding` esconderia uma regressão do #347 atrás de um teste verde.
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

  // Os dois primeiros são os deep links que a issue nomeia: `nino://medical-history` e
  // `nino://pet-health-export` eram o pior caso do levantamento, telas que abriam vazias e mudas
  // sem nada dizendo que o problema era falta de conta.
  //
  // Os dois últimos existem porque o critério de aceite fala em "nenhuma das QUATRO tabs", e uma
  // cerca que só exercita `(health)` e `(pet-profile)` não afirma isso: um refactor que descesse
  // o guard do `(tabs)/_layout` para os layouts de sub-grupo deixaria `(hoje)` e `(dr-pet)`
  // desprotegidas com a suíte inteira verde. Uma rota por tab, então o critério vira medição.
  it.each([
    ['/medical-history', 'medical-history-stub'],
    ['/pet-health-export', 'pet-health-export-stub'],
    ['/daily-digest', 'daily-digest-stub'],
    ['/dr-pet', 'dr-pet-stub'],
  ])('deep link %s sem sessão termina no funil, não numa tela vazia', async (url, stub) => {
    const router = renderRouter(routes(), { initialUrl: url });
    await router;

    // A tela do shell NUNCA montou.
    expect(screen.queryByTestId(stub)).toBeNull();
    // E o tutor está no funil, não numa rota do shell.
    expect(router.getPathname()).toBe('/onboarding');
    expect(screen.getByTestId('onboarding-stub')).toBeTruthy();
  });

  // #347 não pode regredir: quem já passou pelo funil e tem cartoon no device volta para a CASA
  // ANÔNIMA, não para o welcome. Se o guard tivesse `href="/onboarding"` cravado, este teste
  // seria a única coisa a pegar — e é exatamente o tipo de regressão que passa despercebida,
  // porque "foi pro funil" parece certo.
  it('o anônimo com cartoon no device vai para a casa, não para o welcome (não regride o #347)', async () => {
    mockAnonReturn.destination = '/anon-home';

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(router.getPathname()).toBe('/anon-home');
    expect(screen.getByTestId('anon-home-stub')).toBeTruthy();
    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
  });

  // Sem esta linha, um guard escrito como `if (!auth.user) redirect` expulsaria do shell TODO
  // usuário com conta, em todo cold start, no tick antes de o Clerk assentar — e o teste de cima
  // continuaria verde, porque ele nunca olha o estado de carregamento.
  it('sessão ainda carregando não expulsa ninguém: não monta a tela nem redireciona', async () => {
    mockAuthState.loading = true;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(router.getPathname()).toBe('/medical-history');
  });

  // O mesmo para a leitura do device: redirecionar antes dela assentar pisca o welcome e só
  // depois corrige a rota, que é a sensação de "o app me esqueceu" que a #347 existe para matar.
  it('leitura do device ainda em curso não pisca o welcome', async () => {
    mockAnonReturn.resolving = true;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.queryByTestId('onboarding-stub')).toBeNull();
    expect(screen.queryByTestId('medical-history-stub')).toBeNull();
  });

  // CONTROLE POSITIVO do arquivo inteiro. Sem ele, um guard quebrado que redirecionasse SEMPRE
  // deixaria todos os testes acima verdes — eles só afirmam ausências. Este afirma a presença: o
  // shell monta de verdade para quem tem sessão.
  it('com sessão, a rota profunda do shell monta normalmente', async () => {
    mockAuthState.user = { id: 'user-374' };

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(screen.getByTestId('medical-history-stub')).toBeTruthy();
    expect(router.getPathname()).toBe('/medical-history');
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'medical-history']);
  });

  // A leitura do device é uma varredura de arquivos (`listCartoons` faz um `File.exists` por
  // registro). Quem tem sessão nunca vai para destino anônimo nenhum, então pagar por ela em todo
  // cold start de usuário logado seria custo puro — o `enabled` do `useAnonReturn` existe por
  // isso, e sem cerca ele se perde no primeiro refactor.
  it('usuário com sessão não paga a varredura do device', async () => {
    mockAuthState.user = { id: 'user-374' };

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(mockAnonReturnCalls.length).toBeGreaterThan(0);
    expect(mockAnonReturnCalls.every((enabled) => enabled === false)).toBe(true);
  });

  // MUTANTE QUE SOBREVIVIA. O teste acima só prova que a varredura está desligada DEPOIS que o
  // Clerk assenta. Trocar `!auth.loading && !auth.user` por `!auth.user` no guard mantinha os
  // sete verdes e mesmo assim ligava a varredura de disco DURANTE o carregamento, em todo cold
  // start de todo usuário logado — que é exatamente o custo que o teste acima diz proteger. A
  // janela de carregamento é o estado que faltava exercitar.
  it('nem durante o carregamento da sessão a varredura é ligada', async () => {
    mockAuthState.loading = true;
    mockAuthState.user = null;

    const router = renderRouter(routes(), { initialUrl: '/medical-history' });
    await router;

    expect(mockAnonReturnCalls.length).toBeGreaterThan(0);
    expect(mockAnonReturnCalls.every((enabled) => enabled === false)).toBe(true);
  });
});

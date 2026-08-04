// #373: a causa técnica do "eu me senti muito perdido" — telas de saúde empurradas pro Stack
// RAIZ (irmão das tabs) em vez do stack da própria tab. Este teste prova o comportamento oposto:
// empurrar `/vaccinations` a partir da tab Saúde continua DENTRO do stack de Saúde (a barra de
// tabs não é engolida) e "voltar" devolve a raiz da tab, não expulsa do shell.
//
// Reverta `(tabs)/(health)/_layout.tsx` (ou volte `vaccinations.tsx` pro Stack raiz) pra ver este
// teste ficar vermelho — é a régua mecânica do #373.
//
// `renderRouter` (expo-router/testing-library) monta a árvore de rotas de verdade a partir de um
// contexto em memória — os três `_layout` sob teste (raiz, `(tabs)`, `(tabs)/(health)`) são os
// módulos REAIS do app (import direto, não reimplementados aqui); toda tela de conteúdo que não
// participa do fluxo sob teste vira stub, porque o que este teste audita é o GRAFO de navegação,
// não o conteúdo de cada tela.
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
// `navigationTheme` fica com o módulo real — é só um objeto de cores (`DefaultTheme` +
// `@/constants/tokens`), mas o native-stack (`NativeStackView`) lê `theme.colors.background`
// direto; um mock raso `{}` quebra esse acesso e mascara o próprio bug que este teste audita.
jest.mock('@/screens/ErrorBoundary', () => ({ ErrorBoundary: () => null }));
// #374: o shell de tabs virou ÁREA AUTENTICADA, então `(tabs)/_layout` agora chama `useAuth()`.
// Como este teste mocka `AppProviders` (e portanto não tem `AuthProvider` na árvore), sem isto o
// hook lançaria e o teste morreria por falta de provider, não por regressão de navegação.
//
// A sessão é MUTÁVEL de propósito, mesmo que este arquivo só use a autenticada: mock que devolve
// um objeto congelado apaga a dependência junto com o defeito (docs/agents/cercas-de-teste.md).
// Com ela mutável, quem for testar a expulsão do shell daqui muda o estado e vê a rota mudar.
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

// O grafo sob teste, num lugar só: os três `_layout` (raiz, `(tabs)`, `(tabs)/(health)`) são os
// módulos REAIS do app, e toda tela de conteúdo que não participa do fluxo vira stub — o que estes
// testes auditam é o GRAFO, não o conteúdo. Extraído para função quando o #404 acrescentou um
// segundo caso: duas cópias de um mapa de 25 rotas divergem no primeiro que alguém esquecer.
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
    // `render` de `@testing-library/react-native` v14 é assíncrono (mesmo padrão usado no resto
    // do repo, ex. `app-index.test.tsx`), mas `renderRouter` pendura `getSegments`/`getPathname`
    // na Promise que `render` devolve — `await`-ar direto perderia essas props (o `await`
    // resolve pro valor de dentro, não pro objeto-Promise). Por isso guardamos a referência
    // ANTES de esperar o assentamento, e as consultas de conteúdo usam o `screen` global (que aí
    // sim já está vinculado ao render que terminou).
    const router = renderRouter(routeMap(), { initialUrl: '/health' });
    await router;

    expect(screen.getByTestId('health-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'health']);

    // O bug que o #373 conserta: `/vaccinations` vivia solto em `src/app/vaccinations.tsx`,
    // irmão do grupo `(tabs)` no Stack raiz — empurrá-la de dentro da tab Saúde derrubava a
    // barra de tabs por inteiro. Hoje o arquivo mora em `(tabs)/(health)/vaccinations.tsx`.
    await act(() => expoRouter.push('/vaccinations'));
    expect(screen.getByTestId('vaccinations-stub')).toBeTruthy();
    expect(router.getPathname()).toBe('/vaccinations');
    // A prova mecânica de que a rota nasceu DENTRO do stack da tab, não como irmã do grupo
    // `(tabs)` no raiz: os segmentos carregam o grupo `(health)` entre `(tabs)` e a tela.
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'vaccinations']);

    // "voltar" devolve a raiz da tab Saúde — não expulsa do shell (o defeito do #373 seria sair
    // do stack da tab por inteiro, sem tabs, sem contexto).
    expect(expoRouter.canGoBack()).toBe(true);
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/health');
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'health']);
    expect(screen.getByTestId('health-stub')).toBeTruthy();
  });

  // #404 (regra 1, decisão do Paulo de 26/07/2026): o formulário virou rota EMPURRADA, e não sheet.
  // Esta é a prova de que ele é balde 2 e não balde 3, e é a prova de que "o back nativo funciona":
  // com sheet o gesto de saída seria fechar (`presentation: 'formSheet'` no Stack RAIZ, fora do
  // stack da tab), e os segmentos NÃO carregariam `(health)`. Aqui carregam, e `back()` devolve a
  // lista de onde o tutor veio — não a raiz da tab, não fora do shell.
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

  // #404 (regra 1) — a carteira de vacinação, terceira das seis. Mesmo par de asserções das duas do
  // piloto: os segmentos carregam `(health)` (é push dentro da tab, não sheet no Stack raiz) e
  // `back()` devolve a LISTA de onde o tutor veio, não a raiz da tab.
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

  // #404 (regra 1) — o plano de alimentação, quarta das seis.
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

  // #404 (regra 1) — a agenda de medicação, quinta das seis. Aqui o `back()` importa mais que nas
  // outras: a agenda tem estado de DIA, e sair pelo formulário não pode expulsar o tutor do stack.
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

// #404 (regra 1): o par de `saude-tab-stack-navigation.test.tsx` para o outro grupo de tabs. A
// sexta e última tela do #404 é a única cujo formulário NÃO mora no stack de Saúde: o cadastro do
// pet mora em `(pet-profile)`, com a tela que o empurra. Sem este arquivo, a prova de "push dentro
// da tab, e o back devolve a tela de origem" não existiria para ela.
//
// Reverta `(tabs)/(pet-profile)/_layout.tsx` ou mova `pet-profile-form.tsx` pro Stack raiz pra ver
// este teste ficar vermelho.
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
import * as PetProfileLayout from '@/app/(tabs)/(pet-profile)/_layout';

function makeStub(testID: string) {
  return function Stub() {
    return <Text testID={testID}>{testID}</Text>;
  };
}

// O grafo sob teste: os três `_layout` (raiz, `(tabs)`, `(tabs)/(pet-profile)`) são os módulos
// REAIS do app, e toda tela de conteúdo vira stub — o que este teste audita é o GRAFO, não o
// conteúdo.
function routeMap() {
  return {
    _layout: RootLayout,
    index: makeStub('index-stub'),
    'anon-home': makeStub('anon-home-stub'),
    capture: makeStub('capture-stub'),
    'nino-interview': makeStub('nino-interview-stub'),
    onboarding: makeStub('onboarding-stub'),
    // #502: `paywall` SAIU da raiz. Ele era irmão do grupo `(tabs)`, e por isso abrir o paywall
    // engolia o shell inteiro — o mapa abaixo o declara onde ele passou a morar.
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
    // `render` de `@testing-library/react-native` v14 é assíncrono, mas `renderRouter` pendura
    // `getSegments`/`getPathname` na Promise que `render` devolve — `await`-ar direto perderia essas
    // props. Por isso guardamos a referência ANTES de esperar o assentamento.
    const router = renderRouter(routeMap(), { initialUrl: '/pet-profile' });
    await router;

    expect(screen.getByTestId('pet-profile-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'pet-profile']);

    // O cadastro não recebe param nenhum: `usePetProfile()` é query de singular, e é o cache que
    // decide entre criar e editar (ver `PetProfileForm`).
    await act(() => expoRouter.push('/pet-profile-form'));
    expect(screen.getByTestId('pet-profile-form-stub')).toBeTruthy();
    // A prova mecânica de que a rota nasceu DENTRO do stack da tab, não como irmã do grupo
    // `(tabs)` no raiz (que é onde um sheet moraria): os segmentos carregam `(pet-profile)`.
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'pet-profile-form']);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/pet-profile');
    expect(screen.getByTestId('pet-profile-stub')).toBeTruthy();
  });
});

// ============================================================================================
// #502 · O PAYWALL GANHOU ENDEREÇO, e o endereço é o que fecha a lacuna §5.3 de
// `docs/design/navegacao.md`. `docs/product/monetization.md` chama o paywall de DESTINO e não de
// passagem; destino com endereço permanente é a definição do balde 2.
//
// Mova `paywall.tsx` de volta para `src/app/` e este teste fica vermelho no lugar certo: os
// segmentos deixam de carregar `(pet-profile)`, que é a prova mecânica de que a tela nasceu como
// irmã do grupo `(tabs)` — engolindo o shell, sem barra de tabs e sem contexto de volta, que é
// exatamente o defeito que a lei dos 4 baldes existe para corrigir.
// ============================================================================================
describe('Perfil → paywall → voltar (#502 — o paywall é push dentro da tab)', () => {
  it('empurra o paywall DENTRO do stack de Perfil, e o back devolve o perfil de origem', async () => {
    const router = renderRouter(routeMap(), { initialUrl: '/pet-profile' });
    await router;

    await act(() => expoRouter.push({ pathname: '/paywall', params: { source: 'pet_profile' } }));

    expect(screen.getByTestId('paywall-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(pet-profile)', 'paywall']);
    // A saída da tela é `router.back()` quando há pilha (`screens/Paywall/index.tsx`, `leave()`) —
    // e só existe pilha porque a rota é push. Sem isto, "Agora não" não teria para onde voltar.
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/pet-profile');
  });
});

// ============================================================================================
// #479 · A ENTREVISTA DO NINO EXIGE SESSÃO.
//
// O defeito: `/nino-interview` mora no Stack raiz, fora do grupo `(tabs)`, então o guard do #374
// não a cobria. Com `"scheme": "nino"` no `app.json`, `nino://nino-interview` abria direto e a
// tela rodava INTEIRA sem sessão — `useInterviewPersistence` devolve `false` em toda resposta
// (`if (!petId) return false`) e a expulsão só chegava no último passo, quando a navegação final
// para `/daily-digest` batia no guard do shell. O tutor respondia tudo e perdia tudo no fim.
//
// MESMO HARNESS DO #374 (`renderRouter`, rotas reais), e pelo mesmo motivo: a afirmação é sobre
// DEEP LINK. Renderizar o módulo da rota sozinho e ver um `<Redirect>` provaria que o componente
// tem um redirect, não que a rota profunda passa por ele.
//
// Reverta o guard em `app/nino-interview.tsx` para ver estes testes ficarem vermelhos.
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

// A entrevista de verdade puxa a árvore inteira de passos, React Query e persistência — nada
// disso é o que se audita aqui. Vira um marcador: se ele aparece, a tela montou.
jest.mock('@/screens/NinoInterview', () => {
  const { Text } = require('react-native');
  return {
    NinoInterviewScreen: () => <Text testID="nino-interview-screen">entrevista</Text>,
  };
});

// Sessão MUTÁVEL: o guard existe para se comportar diferente conforme o estado da sessão, e as
// três situações que importam (carregando / anônimo / autenticado) são estados no TEMPO. Mock
// congelado apagaria a dependência junto com o defeito (docs/agents/cercas-de-teste.md).
const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => null }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

// #485: o perfil do pet é MUTÁVEL pelos quatro estados que importam, e são quatro porque a
// condição do guard é `isSuccess && !data` — as alternativas erradas (`!data` sozinho,
// `!isLoading && !data`) só se distinguem desta nos estados de CARREGANDO e de ERRO. Um mock que
// só soubesse "tem pet" e "não tem pet" apagaria exatamente a diferença que o guard existe para
// fazer.
//
// `isLoading` está aqui mesmo o guard NÃO o lendo, e o motivo é preciso: sem ele o mock devolveria
// `undefined`, e o mutante `!profile.isLoading && !profile.data` morreria POR ACIDENTE
// (`!undefined` é `true`), não por mérito da cerca. Com o campo fiel ao React Query, o teste de
// CARREGANDO passa a distinguir de verdade, e o de ERRO ganha valor próprio em vez de ser cópia
// dele. Mock fiel é o que faz mutante morrer pelo motivo certo.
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

  // #347 não regride aqui também: quem tem cartoon no device vai para a CASA, não para o welcome.
  it('o anônimo com cartoon no device vai para a casa, não para o welcome', async () => {
    mockAnonReturn.destination = '/anon-home';

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    expect(router.getPathname()).toBe('/anon-home');
  });

  // O CAMINHO REAL desta tela é chegar logo depois do signup. Um guard escrito como
  // `if (!auth.user) redirect` expulsaria exatamente esse tutor, no tick antes de o Clerk
  // assentar — e os testes de cima continuariam verdes, porque só olham ausências.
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

  // CONTROLE POSITIVO. Sem ele, um guard que redirecionasse SEMPRE deixaria todo o resto verde —
  // os outros testes afirmam ausências. Este afirma a presença, e é o caminho real.
  it('com sessão, a entrevista abre normalmente', async () => {
    mockAuthState.user = { id: 'user-479' };

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.getByTestId('nino-interview-screen')).toBeTruthy();
    expect(router.getPathname()).toBe('/nino-interview');
  });

  // ── #485 · o GÊMEO do defeito: falta o PET, não a sessão ───────────────────────────────────
  //
  // `app/index.tsx` modela este estado com nome próprio (`orphaned`), então ele não é hipotético.
  // O tutor autenticado e sem pet passava pelo guard de sessão, respondia a entrevista inteira, e
  // `useInterviewPersistence` descartava cada resposta pelo mesmo `if (!petId) return false`.
  it('autenticado SEM pet não abre a entrevista: volta pro portão, que sabe onde o pet nasce', async () => {
    mockAuthState.user = { id: 'user-485' };
    mockPetProfile.isSuccess = true;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    expect(screen.queryByTestId('nino-interview-screen')).toBeNull();
    // O destino é o PORTÃO, e a asserção para aqui de propósito: para onde o portão manda depois
    // (casa anônima se há cartoon, welcome se não há) é decisão DELE, com cerca própria em
    // `app-index.test.tsx`. Afirmar `/onboarding` aqui seria duplicar aquela decisão neste teste,
    // e ela passaria a ter dois donos que envelhecem separados.
    expect(router.getPathname()).toBe('/');
    expect(screen.getByTestId('index-stub')).toBeTruthy();
  });

  // AS DUAS CERCAS ABAIXO SÃO O CORAÇÃO DO #485, e existem porque a condição errada é TENTADORA:
  // `!profile.data` sozinho parece equivalente e expulsa tutor legítimo em dois estados. Sem elas,
  // a simplificação passa verde — e ela é exatamente o tipo de "limpeza" que alguém faz depois.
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

  // Este teste NÃO é cópia do de cima, e a diferença é `isLoading: false`: aqui a query já
  // terminou, e terminou MAL. É ele que mata o mutante `!profile.isLoading && !profile.data` — o
  // idioma copiado de `app/index.tsx`, que é o erro mais provável de todos, porque parece certo e
  // já existe no repo.
  it('ERRO ao ler o perfil não expulsa: "não sei" não é "não tem pet"', async () => {
    mockAuthState.user = { id: 'user-485' };
    mockPetProfile.isSuccess = false;
    mockPetProfile.isError = true;
    mockPetProfile.isLoading = false;
    mockPetProfile.data = null;

    const router = renderRouter(routes(), { initialUrl: '/nino-interview' });
    await router;

    // `usePetProfile` já cai no cache antes de lançar, então `isError` significa "não sei". Diante
    // de "não sei", um blip de rede não pode custar ao tutor a tela inteira.
    expect(screen.getByTestId('nino-interview-screen')).toBeTruthy();
  });

  // A varredura de disco (`listCartoons` faz um `File.exists` por registro) não pode ser paga por
  // quem tem sessão, nem DURANTE o carregamento dela — o mutante que sobreviveu no #374 foi
  // exatamente este, e a lição vale para o guard irmão.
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

const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: (props: { href: string }) => {
    mockRedirect(props.href);
    const { Text } = require('react-native');
    return <Text testID="redirect">{props.href}</Text>;
  },
}));

const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => mockAuthState,
}));

const mockProfileState: { data: unknown; isLoading: boolean } = { data: null, isLoading: false };
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfileState,
}));

// #347: o ramo anônimo do portão passou a depender do device (cartoon salvo / job em voo). O
// hook é testado de verdade contra o storage em `useAnonReturn.test.ts`; aqui ele é o roteiro
// que o portão tem que OBEDECER.
const mockAnonReturn: { resolving: boolean; destination: string } = {
  resolving: false,
  destination: '/onboarding',
};
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: () => mockAnonReturn,
}));

import { render } from '@testing-library/react-native';

import Index from '@/app/index';

// #227: `/` deixou de mandar sempre pro onboarding — agora é um portão que resolve auth+pet
// antes de decidir entre onboarding (funil novo) e a tab "Hoje" (usuário de volta).
//
// Lupa/#234 (B1): este teste NUNCA pode viver dentro de `src/app/` — qualquer arquivo ali é
// tratado como rota pelo Expo Router e entra no bundle de runtime, arrastando
// `@testing-library/react-native` pro app de produção (Metro 500 no boot, invisível pra
// jest/typecheck/lint). Testes de arquivos de rota vivem em `src/__tests__/`, importando a rota
// pelo alias `@/app/...` (mesmo padrão de `capture.test.tsx`).
describe('app/index — portão auth+pet (#227)', () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockAuthState.user = null;
    mockAuthState.loading = false;
    mockProfileState.data = null;
    mockProfileState.isLoading = false;
    mockAnonReturn.resolving = false;
    mockAnonReturn.destination = '/onboarding';
  });

  it('enquanto auth ainda carrega, não redireciona (evita flash pro onboarding)', async () => {
    mockAuthState.loading = true;
    const { queryByTestId } = await render(<Index />);
    expect(queryByTestId('redirect')).toBeNull();
  });

  it('sem usuário autenticado e sem nada no device: onboarding (primeira visita intocada)', async () => {
    const { getByText } = await render(<Index />);
    expect(getByText('/onboarding')).toBeTruthy();
  });

  // #347 — o vazamento que esta cerca fecha: quem já gerou, tocou "agora não" e volta no dia
  // seguinte NÃO pode cair no welcome como se nunca tivesse estado ali. O caminho natural dali
  // é gerar outro cartoon, queimando cota de AQUISIÇÃO que é de gente nova (spec-06 §10.6).
  it('anônimo que já gerou NÃO cai no welcome: vai pra casa anônima', async () => {
    mockAnonReturn.destination = '/anon-home';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/anon-home')).toBeTruthy();
    expect(queryByText('/onboarding')).toBeNull();
  });

  // A resposta ao TODO que a #339 deixou aberto: o gancho de retomada é de ROTA (vive em
  // `/capture`), então o portão leva o tutor até a rota que já é dona dele. Calado, como manda
  // o §9.3: nenhuma copy, nenhum prompt.
  it('anônimo com job em voo vai pra captura, onde a retomada calada da #339 mora', async () => {
    mockAnonReturn.destination = '/capture';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/capture')).toBeTruthy();
    expect(queryByText('/onboarding')).toBeNull();
  });

  it('enquanto a leitura do device não assenta, o portão não pisca o welcome', async () => {
    mockAnonReturn.resolving = true;
    mockAnonReturn.destination = '/onboarding';
    const { queryByTestId } = await render(<Index />);
    expect(queryByTestId('redirect')).toBeNull();
  });

  it('autenticado, perfil ainda carregando: não redireciona ainda', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.isLoading = true;
    const { queryByTestId } = await render(<Index />);
    expect(queryByTestId('redirect')).toBeNull();
  });

  it('autenticado com pet salvo: vai direto pra tab Hoje (daily-digest)', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = { id: 'pet-1' };
    const { getByText } = await render(<Index />);
    expect(getByText('/daily-digest')).toBeTruthy();
  });

  it('autenticado, sem pet e sem nada no device: onboarding', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = null;
    const { getByText } = await render(<Index />);
    expect(getByText('/onboarding')).toBeTruthy();
  });

  // CERCA da ARMADILHA que a #347 abriria sem este ramo, e ela NÃO se cura sozinha: o tutor cria
  // conta na casa anônima (o convite é critério de aceite da issue), mas nada ali semeia o pet —
  // o seed depende de `species` num store em memória que o cold start apaga (#439). No próximo
  // boot ele é autenticado e sem pet: caía no welcome, refazia o funil, e `showSignUpCta`
  // (`app/capture.tsx`) exige `!authUser` — quem já tem sessão nunca reativa o seed. Resultado:
  // welcome em todo cold start, para sempre, com o cartoon dele sem tela nenhuma. O cartoon no
  // disco é a prova de que ele já passou pelo funil, e a casa é onde essa prova mora.
  it('autenticado sem pet MAS com cartoon no device: casa anônima, nunca o welcome', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = null;
    mockAnonReturn.destination = '/anon-home';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/anon-home')).toBeTruthy();
    expect(queryByText('/onboarding')).toBeNull();
  });

  // O `/capture` do `useAnonReturn` existe para a retomada calada do ANÔNIMO. Para uma sessão que
  // o seed não alcança, a captura não tem o que fazer — e mandá-lo pra lá o deixaria de novo sem
  // caminho de volta pro cartoon. Só a casa, ou o welcome.
  it('autenticado sem pet com job em voo e sem cartoon: onboarding, não a captura', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = null;
    mockAnonReturn.destination = '/capture';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/onboarding')).toBeTruthy();
    expect(queryByText('/capture')).toBeNull();
  });

  it('autenticado sem pet: espera a leitura do device antes de decidir', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = null;
    mockAnonReturn.resolving = true;
    const { queryByTestId } = await render(<Index />);
    expect(queryByTestId('redirect')).toBeNull();
  });
});

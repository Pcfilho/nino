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

const mockAnonReturn: { resolving: boolean; destination: string } = {
  resolving: false,
  destination: '/onboarding',
};
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: () => mockAnonReturn,
}));

import { render } from '@testing-library/react-native';

import Index from '@/app/index';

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

  it('anônimo que já gerou NÃO cai no welcome: vai pra casa anônima', async () => {
    mockAnonReturn.destination = '/anon-home';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/anon-home')).toBeTruthy();
    expect(queryByText('/onboarding')).toBeNull();
  });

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

  it('autenticado sem pet MAS com cartoon no device: casa anônima, nunca o welcome', async () => {
    mockAuthState.user = { id: 'user-1' };
    mockProfileState.data = null;
    mockAnonReturn.destination = '/anon-home';
    const { getByText, queryByText } = await render(<Index />);
    expect(getByText('/anon-home')).toBeTruthy();
    expect(queryByText('/onboarding')).toBeNull();
  });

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

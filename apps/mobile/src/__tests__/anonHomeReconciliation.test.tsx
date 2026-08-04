// ============================================================================================
// #439 · A CERCA DO LAÇO QUENTE — e ela só funciona porque aqui o hook é REAL.
//
// A primeira tentativa desta cerca viveu em `anonHomeSignup.test.tsx`, onde `usePostSignupClaim`
// está mockado. Ela passava com o `reconciledRef` DELETADO, ou seja, não guardava nada: o mock não
// tem `claimedRef`, então a liberação-em-falha nunca interage com o efeito, e as duas metades do
// laço estavam apagadas. É a lição de `docs/agents/cercas-de-teste.md` acontecendo pela terceira
// vez na mesma issue.
//
// Aqui o hook é montado de verdade. Só a REDE é mockada. O mecanismo que se quer pegar:
//   claim falha → `claimedRef` libera → `setStatus('failed')` re-renderiza → `seed` é objeto novo
//   a cada render → `claim`/`runClaim` trocam de identidade → deps do efeito mudam → dispara de
//   novo → para sempre, batendo na rede.
// ============================================================================================

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'token-1' }),
}));

jest.mock('@/components/ui/NinoMascot', () => ({ NinoMascot: () => null }));
jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn() }));

// #508: a casa anônima segura os `ShareCard` (execução de compartilhar/salvar) fora da tela pelo
// tempo de vida inteiro dela, não só quando o sheet `/share-format` está aberto — estes módulos
// nativos entram no import estático mesmo quando o teste não aperta share/save. Sem mock,
// `expo-media-library` estoura fora de um device de verdade.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'file:///mock-cache/share-card.png'),
}));

jest.mock('@/lib/localCartoon', () => ({
  getLatestCartoon: jest.fn(async () => ({
    jobId: 'job-1',
    uri: 'file:///c/job-1.png',
    createdAt: '2026-07-25T10:00:00.000Z',
  })),
}));
jest.mock('@/lib/pendingGeneration', () => ({ getPendingGeneration: jest.fn(async () => null) }));
jest.mock('@/lib/signupInvite', () => ({
  isSignupInviteDismissed: jest.fn(async () => true),
  dismissSignupInvite: jest.fn(async () => undefined),
}));

// A REDE, e só ela. `usePostSignupClaim` NÃO é mockado: é ele que tem a trava cuja liberação
// alimenta o laço.
const mockClaimAnonymousSession = jest.fn();
jest.mock('@/lib/postSignupClaim', () => ({
  claimAnonymousSession: (...args: unknown[]) => mockClaimAnonymousSession(...args),
}));

const mockCreatePet = jest.fn(async (..._args: unknown[]) => undefined);
const mockProfile = {
  data: null as unknown,
  isLoading: false,
  error: null as unknown,
  refetch: async () => ({ data: mockProfile.data }),
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfile,
  useCreatePetProfile: () => ({
    mutateAsync: (...args: unknown[]) => mockCreatePet(...args),
    isPending: false,
  }),
}));

import { act, render, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { useOnboardingStore } from '@/stores/useOnboardingStore';

import AnonHomeRoute from '@/app/anon-home';

const IDENTITY = { species: 'cat', confidence: 0.9, breedGuess: null, baseColor: null };

async function settle(ms = 60) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

describe('app/anon-home — reconciliação com o hook REAL (#439)', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    // mockReset e não mockClear: um `mockRejectedValue` de outro teste SOBREVIVE ao clear e
    // contamina o caminho feliz do seguinte.
    mockCreatePet.mockReset();
    mockCreatePet.mockResolvedValue(undefined);
    mockClaimAnonymousSession.mockReset();
    mockProfile.data = null;
    mockProfile.isLoading = false;
    mockProfile.error = null;
    useOnboardingStore.setState({ species: null, petName: '', visionIdentity: null });
  });

  // A CERCA. Com o `reconciledRef` removido, isto tem que ficar VERMELHO.
  //
  // A falha é no SEED (criar o pet), não na rede do reclaim: é o caminho que passa pelo `fail()`
  // e portanto LIBERA a trava do hook, que é a metade do laço que vem de dentro. Falhar antes
  // disso não exercitaria o mecanismo.
  it('claim que falha NÃO vira laço de rede: uma tentativa, e para', async () => {
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: IDENTITY });
    mockCreatePet.mockRejectedValue(new Error('rede'));

    await render(<AnonHomeRoute />);
    await settle(150);

    expect(mockCreatePet.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockClaimAnonymousSession.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  // O irmão do de cima: se a promessa de "nunca lança" do módulo de rede quebrar, isso tem que
  // virar `failed` e parar, e não uma rejeição solta dentro do efeito.
  it('rede que LANÇA não derruba nem repete', async () => {
    mockClaimAnonymousSession.mockRejectedValue(new Error('boom'));

    await render(<AnonHomeRoute />);
    await settle(150);

    expect(mockClaimAnonymousSession.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  // O caminho feliz, ponta a ponta e sem mock do hook: o pet nasce e a entrevista abre UMA vez.
  it('autenticado sem pet: o pet nasce e a entrevista abre uma vez só', async () => {
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 1, identity: IDENTITY });

    await render(<AnonHomeRoute />);

    await waitFor(() => expect(mockCreatePet).toHaveBeenCalledTimes(1));
    expect(mockCreatePet).toHaveBeenCalledWith(expect.objectContaining({ species: 'cat' }));
    await settle(80);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/nino-interview');
  });

  it('sem identidade não semeia e não navega, e também não repete', async () => {
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: null });

    await render(<AnonHomeRoute />);
    await settle(120);

    expect(mockCreatePet).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockClaimAnonymousSession.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

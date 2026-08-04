// ============================================================================================
// #439 · A ARMADILHA que a #347 abriu sem querer, medida na ROTA.
//
// O tutor cria conta na casa anônima (o convite é critério de aceite da #347) e ficava
// autenticado e SEM PET. No cold start seguinte o portão via `auth.user` + `profile.data == null`
// e o mandava pro welcome — e não se curava sozinho, porque `showSignUpCta` (`app/capture.tsx`)
// exige `!authUser`: quem já tem sessão nunca reativa o seed. Ele refazia o funil para sempre.
//
// Estas cercas medem o corredor da ROTA (`app/anon-home.tsx`), não da tela, porque é a rota que
// tem `useAuth` — a tela segue proibida de tocar em auth (cerca do "sem conta", em
// `screens/AnonHome/index.test.tsx`).
// ============================================================================================

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockReplace = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

const mockAuthUser: { user: { id: string } | null } = { user: { id: 'user-1' } };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mockAuthUser.user, loading: false, getToken: async () => 'token-1' }),
}));

jest.mock('@/components/ui/NinoMascot', () => ({ NinoMascot: () => null }));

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

jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn() }));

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

// ⚠️ O hook do passo pós-signup é mockado AQUI, e isso é legítimo SÓ porque ele tem cerca própria
// que o monta de verdade (`src/hooks/usePostSignupClaim.test.tsx`, com o store vazio). Sem aquela,
// este mock apagaria a única dimensão onde o defeito mora — foi exatamente o que aconteceu na
// primeira versão deste PR: 32 testes verdes com a feature quebrada. Ver
// `docs/agents/cercas-de-teste.md`. O que ESTE arquivo mede é o DESPACHO: quem navega, quando.
const mockClaim = jest.fn(async () => 'seeded' as string);
jest.mock('@/hooks/usePostSignupClaim', () => ({
  usePostSignupClaim: () => ({ claim: mockClaim, status: 'idle' }),
}));

const mockPetProfile: { data: unknown; isLoading: boolean; error: unknown } = {
  data: null,
  isLoading: false,
  error: null,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockPetProfile,
}));

import { act, render, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import AnonHomeRoute from '@/app/anon-home';

describe('app/anon-home — o pet nasce depois do signup (#439)', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockPush.mockClear();
    mockClaim.mockClear();
    mockClaim.mockResolvedValue('seeded');
    mockAuthUser.user = { id: 'user-1' };
    // Default dos testes de DESPACHO por sinal: o perfil ainda carregando, para a reconciliação de
    // cold start (testada no bloco próprio abaixo) não disparar junto e confundir a contagem.
    mockPetProfile.data = null;
    mockPetProfile.isLoading = true;
    mockPetProfile.error = null;
    useSheetReturnStore.setState({ signUpCompleted: false });
  });

  async function renderRoute() {
    const screen = await render(<AnonHomeRoute />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());
    return screen;
  }

  it('signup completo dispara o passo pós-signup', async () => {
    await renderRoute();

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    await waitFor(() => expect(mockClaim).toHaveBeenCalled());
  });

  // O pet existe: o tutor segue para a entrevista do Nino (#346), que sabe lidar com pet sem nome
  // e pergunta o nome justamente a quem chegar sem ele.
  it('com o pet semeado, segue para a entrevista — e com replace, não push', async () => {
    await renderRoute();

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/nino-interview'));
    expect(mockPush).not.toHaveBeenCalledWith('/nino-interview');
  });

  // CERCA DO "PARADO, NUNCA QUEBRADO": sem identidade não há espécie, e espécie é o único
  // requisito duro do seed. Navegar mesmo assim largaria o tutor numa entrevista sobre um pet que
  // não existe. Ele fica na casa, com o cartoon — e o próximo boot tenta de novo.
  it('sem identidade, NÃO navega: o tutor fica na casa com o cartoon dele', async () => {
    mockClaim.mockResolvedValue('no_identity');
    const screen = await renderRoute();

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    await waitFor(() => expect(mockClaim).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('falha de rede também não navega, e não vira tela de erro', async () => {
    mockClaim.mockResolvedValue('failed');
    const screen = await renderRoute();

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    await waitFor(() => expect(mockClaim).toHaveBeenCalled());
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId('anon-home-screen')).toBeTruthy();
  });

  // Sem signup nenhum e com o perfil ainda carregando, nada acontece.
  it('sem signup e sem perfil resolvido, o passo pós-signup não roda', async () => {
    await renderRoute();

    expect(mockClaim).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  // ==========================================================================================
  // RECONCILIAÇÃO — a metade que faltava, achada no review adversarial.
  //
  // O sinal de signup (`useSheetReturnStore`) é TRANSIENTE: num cold start ele é `false`, então
  // nada dispararia o claim. E o tutor autenticado-sem-pet que cai aqui não consegue reproduzi-lo,
  // porque o convite de conta some para quem já tem conta — não há `/sign-up` para tocar. Sem
  // isto, UMA falha de rede no momento do signup prendia o tutor para sempre, só que numa tela
  // mais bonita que o welcome.
  // ==========================================================================================
  describe('reconciliação de cold start', () => {
    it('autenticado e sem pet, tenta o claim sozinho — sem depender do sinal de signup', async () => {
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;

      await renderRoute();

      await waitFor(() => expect(mockClaim).toHaveBeenCalled());
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/nino-interview'));
    });

    it('com pet já criado, não tenta nada: é idempotente por estado', async () => {
      mockPetProfile.isLoading = false;
      mockPetProfile.data = { id: 'pet-1' };

      await renderRoute();

      expect(mockClaim).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('anônimo não dispara reconciliação nenhuma', async () => {
      mockAuthUser.user = null;
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;

      await renderRoute();

      expect(mockClaim).not.toHaveBeenCalled();
    });

    // CERCA DO LAÇO QUENTE, e o mecanismo é medido, não temido: claim falha → a trava do hook
    // libera (para a próxima tentativa existir) → o re-render troca a identidade de `claim`/
    // `runClaim` → as deps do efeito mudam → ele dispara de novo → para sempre, batendo na rede.
    // As duas correções pedidas pelo review (reconciliar por estado, não queimar a tentativa) são
    // perigosas JUNTAS. Sem esta cerca, apagar o `reconciledRef` deixava 34 testes verdes.
    it('claim que FALHA não vira laço: tenta uma vez e para', async () => {
      mockClaim.mockResolvedValue('failed');
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;

      await renderRoute();

      await waitFor(() => expect(mockClaim).toHaveBeenCalled());
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(mockClaim).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
    });

    // Perfil em ERRO não é o mesmo que perfil VAZIO. `isLoading` do React Query v5 é
    // `isPending && isFetching`, então uma query que falhou satisfaz `!isLoading && !data` — e
    // semear ali criaria um pet duplicado, porque `POST /pets` não tem dedup por usuário.
    it('perfil em erro não semeia nada: sem pet não é o mesmo que não sei', async () => {
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;
      mockPetProfile.error = new Error('rede');

      await renderRoute();

      expect(mockClaim).not.toHaveBeenCalled();
    });

    // As DUAS portas podem disparar na mesma montagem. A segunda encontra a trava fechada e
    // recebe `skipped` — que NÃO navega. Antes ela recebia o status memorizado `'seeded'` e
    // navegava de novo: remount da entrevista no pico do funil, com analytics duplicada.
    it('as duas portas na mesma montagem navegam UMA vez só', async () => {
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;
      mockClaim.mockResolvedValueOnce('seeded').mockResolvedValue('skipped');

      await renderRoute();
      await waitFor(() => expect(mockClaim).toHaveBeenCalled());

      await act(async () => {
        useSheetReturnStore.getState().completeSignUp();
      });

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/nino-interview'));
      expect(mockReplace).toHaveBeenCalledTimes(1);
    });
  });
});

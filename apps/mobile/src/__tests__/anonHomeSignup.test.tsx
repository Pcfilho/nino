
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

  it('com o pet semeado, segue para a entrevista — e com replace, não push', async () => {
    await renderRoute();

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/nino-interview'));
    expect(mockPush).not.toHaveBeenCalledWith('/nino-interview');
  });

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

  it('sem signup e sem perfil resolvido, o passo pós-signup não roda', async () => {
    await renderRoute();

    expect(mockClaim).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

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

    it('perfil em erro não semeia nada: sem pet não é o mesmo que não sei', async () => {
      mockPetProfile.isLoading = false;
      mockPetProfile.data = null;
      mockPetProfile.error = new Error('rede');

      await renderRoute();

      expect(mockClaim).not.toHaveBeenCalled();
    });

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

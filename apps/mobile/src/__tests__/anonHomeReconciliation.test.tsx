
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
    mockCreatePet.mockReset();
    mockCreatePet.mockResolvedValue(undefined);
    mockClaimAnonymousSession.mockReset();
    mockProfile.data = null;
    mockProfile.isLoading = false;
    mockProfile.error = null;
    useOnboardingStore.setState({ species: null, petName: '', visionIdentity: null });
  });

  it('claim que falha NÃO vira laço de rede: uma tentativa, e para', async () => {
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: IDENTITY });
    mockCreatePet.mockRejectedValue(new Error('rede'));

    await render(<AnonHomeRoute />);
    await settle(150);

    expect(mockCreatePet.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockClaimAnonymousSession.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('rede que LANÇA não derruba nem repete', async () => {
    mockClaimAnonymousSession.mockRejectedValue(new Error('boom'));

    await render(<AnonHomeRoute />);
    await settle(150);

    expect(mockClaimAnonymousSession.mock.calls.length).toBeLessThanOrEqual(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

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


const mockClaimAnonymousSession = jest.fn();
const mockReclaimAnonymousSession = jest.fn();
jest.mock('@/lib/postSignupClaim', () => ({
  claimAnonymousSession: (...args: unknown[]) => mockClaimAnonymousSession(...args),
  reclaimAnonymousSession: (...args: unknown[]) => mockReclaimAnonymousSession(...args),
}));

jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn() }));

const mockGetToken = jest.fn(async () => 'token-1' as string | null);
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: () => mockGetToken() }),
}));

let callOrder: string[] = [];

const mockCreatePet = jest.fn(async (..._args: unknown[]) => {
  callOrder.push('seed');
});
const mockProfile = {
  data: null as unknown,
  isLoading: false,
  error: null as unknown,
  refetch: async () => ({ data: mockProfile.data }),
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfile,
  useCreatePetProfile: () => ({ mutateAsync: (...args: unknown[]) => mockCreatePet(...args), isPending: false }),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { usePostSignupClaim } from './usePostSignupClaim';

const IDENTITY = { species: 'cat', confidence: 0.9, breedGuess: null, baseColor: null };

describe('usePostSignupClaim (#439)', () => {
  beforeEach(() => {
    mockClaimAnonymousSession.mockReset();
    mockReclaimAnonymousSession.mockReset();
    mockCreatePet.mockClear();
    mockGetToken.mockClear();
    mockGetToken.mockResolvedValue('token-1');
    mockProfile.data = null;
    mockProfile.isLoading = false;
    mockProfile.error = null;
    callOrder = [];
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 1, identity: IDENTITY, alreadyEvaluated: false });
    mockReclaimAnonymousSession.mockImplementation(async () => {
      callOrder.push('reclaim2');
      return { enqueued: 1, alreadyEvaluated: false, reclaimed: 0 };
    });
    useOnboardingStore.setState({ species: null, petName: '', visionIdentity: null });
  });

  it('com o store VAZIO, o pet nasce com a espécie medida na foto', async () => {
    const { result } = await renderHook(() => usePostSignupClaim());

    let status: string | undefined;
    await act(async () => {
      status = await result.current.claim();
    });

    expect(status).toBe('seeded');
    expect(mockCreatePet).toHaveBeenCalledWith(expect.objectContaining({ species: 'cat' }));
  });

  it('não carrega o nome do pet anterior para o pet novo', async () => {
    useOnboardingStore.setState({ petName: 'Bidu' });

    const { result } = await renderHook(() => usePostSignupClaim());
    await act(async () => {
      await result.current.claim();
    });

    expect(mockCreatePet).toHaveBeenCalledWith(expect.not.objectContaining({ name: 'Bidu' }));
  });

  it('sem identidade não semeia nada, e diz por quê', async () => {
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: null, alreadyEvaluated: false });
    const { result } = await renderHook(() => usePostSignupClaim());

    let status: string | undefined;
    await act(async () => {
      status = await result.current.claim();
    });

    expect(status).toBe('no_identity');
    expect(mockCreatePet).not.toHaveBeenCalled();
  });

  it('perfil que já existe não cria pet duplicado', async () => {
    mockProfile.data = { id: 'pet-1' };
    const { result } = await renderHook(() => usePostSignupClaim());

    let status: string | undefined;
    await act(async () => {
      status = await result.current.claim();
    });

    expect(status).toBe('seeded');
    expect(mockCreatePet).not.toHaveBeenCalled();
  });

  it('falha libera a trava — a próxima tentativa acontece', async () => {
    mockGetToken.mockResolvedValue(null);
    const { result } = await renderHook(() => usePostSignupClaim());

    await act(async () => {
      expect(await result.current.claim()).toBe('failed');
    });

    mockGetToken.mockResolvedValue('token-1');
    await act(async () => {
      expect(await result.current.claim()).toBe('seeded');
    });
    expect(mockCreatePet).toHaveBeenCalled();
  });

  it('sucesso tranca, e o segundo disparo devolve skipped em vez de seeded', async () => {
    const { result } = await renderHook(() => usePostSignupClaim());

    await act(async () => {
      expect(await result.current.claim()).toBe('seeded');
    });
    await act(async () => {
      expect(await result.current.claim()).toBe('skipped');
    });

    await waitFor(() => expect(mockClaimAnonymousSession).toHaveBeenCalledTimes(1));
    expect(mockCreatePet).toHaveBeenCalledTimes(1);
  });

  it('pet que só aparece no refetch também impede a criação duplicada', async () => {
    mockProfile.data = null;
    const { result } = await renderHook(() => usePostSignupClaim());
    mockProfile.data = { id: 'pet-1' };

    await act(async () => {
      expect(await result.current.claim()).toBe('seeded');
    });

    expect(mockCreatePet).not.toHaveBeenCalled();
  });

  it('seed que rejeita vira failed, sem lançar', async () => {
    mockCreatePet.mockRejectedValueOnce(new Error('rede'));
    const { result } = await renderHook(() => usePostSignupClaim());

    await act(async () => {
      expect(await result.current.claim()).toBe('failed');
    });
  });

  describe('segunda chamada ao presente de signup (#499)', () => {
    it('a segunda chamada acontece DEPOIS do seed — não antes, não em paralelo', async () => {
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('seeded');
      });

      expect(callOrder).toEqual(['seed', 'reclaim2']);
    });

    it('alreadyEvaluated:true na primeira chamada encerra o assunto — sem segunda chamada', async () => {
      mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: IDENTITY, alreadyEvaluated: true });
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('seeded');
      });

      expect(mockReclaimAnonymousSession).not.toHaveBeenCalled();
      expect(mockCreatePet).toHaveBeenCalled();
    });

    it('sem identidade, o pet nunca nasce e a segunda chamada nem existe', async () => {
      mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: null, alreadyEvaluated: false });
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('no_identity');
      });

      expect(mockReclaimAnonymousSession).not.toHaveBeenCalled();
    });

    it('a segunda chamada que falha não derruba o seed que já deu certo', async () => {
      mockReclaimAnonymousSession.mockRejectedValue(new Error('rede'));
      const { result } = await renderHook(() => usePostSignupClaim());

      let status: string | undefined;
      await act(async () => {
        status = await result.current.claim();
      });

      expect(status).toBe('seeded');
      expect(mockCreatePet).toHaveBeenCalled();
    });

    it('uma tentativa por gatilho: a segunda chamada não se repete num segundo claim() da mesma montagem', async () => {
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('seeded');
      });
      await act(async () => {
        expect(await result.current.claim()).toBe('skipped');
      });

      expect(mockReclaimAnonymousSession).toHaveBeenCalledTimes(1);
    });
  });
});

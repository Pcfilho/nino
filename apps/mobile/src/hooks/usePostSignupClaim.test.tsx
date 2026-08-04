// ============================================================================================
// #439 · A CERCA QUE FALTAVA, e ela nasce de um defeito medido.
//
// A primeira versão deste PR tinha 32 testes verdes com a feature 100% quebrada: `usePostSignupClaim`
// — o arquivo onde a composição acontece — estava MOCKADO nos testes de rota, e o módulo puro
// (`postSignupClaim.ts`) só cobria rede e disco. O único lugar onde o defeito podia aparecer não
// tinha uma linha de cobertura.
//
// O defeito: `seed` (de `useSeedPetFromOnboarding`) fecha sobre `species` lido no RENDER. Escrever
// no store e chamar o seed no MESMO ciclo pegava o valor velho (`null`) e estourava
// `missing_species`. O pet nunca nascia.
//
// Por isso este arquivo monta o hook DE VERDADE, com o store VAZIO — que é o estado real da sessão
// de retorno, a razão de a #439 existir. Ver `docs/agents/cercas-de-teste.md`.
// ============================================================================================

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

// Registra QUEM chamou o quê, na ORDEM real — é o que prova (#499) que a segunda chamada a
// `signup-mini-set` acontece DEPOIS do seed, não antes: um `toHaveBeenCalled()` isolado não
// distingue "chamou depois" de "chamou antes por engano e deu certo mesmo assim".
let callOrder: string[] = [];

// O seed NÃO é mockado: ele é a metade da composição que estava quebrada. O que é mockado é a
// camada abaixo dele — a criação do pet e a leitura do perfil —, que é rede.
const mockCreatePet = jest.fn(async (..._args: unknown[]) => {
  callOrder.push('seed');
});
// `refetch` LÊ o mock em vez de devolver constante: com retorno fixo, o caminho
// `profile.data ?? (await profile.refetch()).data` de `seed` fica inalcançável, e é justamente o
// estado da reconciliação de cold start (perfil nulo no render, pet existindo no servidor).
// Constante apaga a dimensão — `docs/agents/cercas-de-teste.md`.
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
    // #499: a PRIMEIRA chamada (dentro de `claimAnonymousSession`) roda antes do pet existir —
    // `alreadyEvaluated: false` é o caso real medido nesse instante (contrato §6.1), e é o que
    // ABRE espaço para a segunda chamada que este hook faz depois do seed.
    mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 1, identity: IDENTITY, alreadyEvaluated: false });
    mockReclaimAnonymousSession.mockImplementation(async () => {
      callOrder.push('reclaim2');
      return { enqueued: 1, alreadyEvaluated: false, reclaimed: 0 };
    });
    // O estado REAL da sessão de retorno: store em memória, apagado pelo cold start.
    useOnboardingStore.setState({ species: null, petName: '', visionIdentity: null });
  });

  // A CERCA CENTRAL. Com o store vazio — que é o caso que a issue existe para resolver — o pet
  // TEM que nascer. Antes da correção isto devolvia 'failed' e `createPet` nunca era chamado.
  it('com o store VAZIO, o pet nasce com a espécie medida na foto', async () => {
    const { result } = await renderHook(() => usePostSignupClaim());

    let status: string | undefined;
    await act(async () => {
      status = await result.current.claim();
    });

    expect(status).toBe('seeded');
    expect(mockCreatePet).toHaveBeenCalledWith(expect.objectContaining({ species: 'cat' }));
  });

  // O nome NÃO viaja do store: ele não é limpo entre gerações, então o tutor que nomeou o pet A e
  // gerou o pet B pelo ramo "de outro pet" (#347) semearia o gato com o nome do cachorro.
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

  // Falha NÃO pode queimar a única tentativa: esta tela é a casa do tutor sem pet, e ele voltaria
  // aqui para sempre sem nunca tentar de novo.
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

  // Sucesso, sim, tranca: um segundo disparo do sinal pegajoso gastaria duas viagens de rede no
  // momento mais sensível do funil. E o no-op DIZ que é no-op (`skipped`), em vez de repetir o
  // último status — devolver `'seeded'` de novo fazia quem navega nesse status navegar duas vezes.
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

  // O pet aparece no REFETCH, não no render — que é o estado real da reconciliação de cold start:
  // a query ainda não trouxe o perfil quando o claim começa. Não pode nascer um segundo pet.
  it('pet que só aparece no refetch também impede a criação duplicada', async () => {
    mockProfile.data = null;
    const { result } = await renderHook(() => usePostSignupClaim());
    // Chega depois da montagem, como a query resolvendo no meio do caminho.
    mockProfile.data = { id: 'pet-1' };

    await act(async () => {
      expect(await result.current.claim()).toBe('seeded');
    });

    expect(mockCreatePet).not.toHaveBeenCalled();
  });

  // O `catch` em volta do seed: criar o pet falhando é rede, não erro do tutor.
  it('seed que rejeita vira failed, sem lançar', async () => {
    mockCreatePet.mockRejectedValueOnce(new Error('rede'));
    const { result } = await renderHook(() => usePostSignupClaim());

    await act(async () => {
      expect(await result.current.claim()).toBe('failed');
    });
  });

  /**
   * #499 · O PRESENTE DE SIGNUP NA CASA ANÔNIMA — a cerca do GATILHO que faltava.
   *
   * O #457 consertou o servidor: `enqueued: 0` deixou de queimar o marcador. Mas ESTE hook chama
   * `signup-mini-set` uma vez só, ANTES do seed — no instante em que o tutor provadamente ainda
   * não tem pet (contrato §6.1). O presente ficava "de pé" no servidor para sempre, porque
   * ninguém voltava para buscá-lo. Estas cercas provam que a volta agora existe, no momento
   * certo, e só uma vez. Aninhado no describe de fora para herdar o `beforeEach` real (token,
   * perfil, store, e os defaults dos dois mocks de `postSignupClaim`) — um describe irmão não
   * herdaria nada disso, e as quatro primeiras versões destas cercas passaram por engano
   * exatamente por isso (mocks nunca resetados entre os testes deste bloco).
   */
  describe('segunda chamada ao presente de signup (#499)', () => {
    it('a segunda chamada acontece DEPOIS do seed — não antes, não em paralelo', async () => {
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('seeded');
      });

      expect(callOrder).toEqual(['seed', 'reclaim2']);
    });

    it('alreadyEvaluated:true na primeira chamada encerra o assunto — sem segunda chamada', async () => {
      // O contrato é taxativo (§6.1): "não chame mais". Isto só pode ser exercido de verdade se
      // o teste também provar que a chamada NÃO aconteceu — `not.toHaveBeenCalled()` é a metade
      // que faltaria numa cerca que só olhasse o status final.
      mockClaimAnonymousSession.mockResolvedValue({ reclaimed: 0, identity: IDENTITY, alreadyEvaluated: true });
      const { result } = await renderHook(() => usePostSignupClaim());

      await act(async () => {
        expect(await result.current.claim()).toBe('seeded');
      });

      expect(mockReclaimAnonymousSession).not.toHaveBeenCalled();
      expect(mockCreatePet).toHaveBeenCalled(); // o pet ainda nasce — só o presente não é buscado de novo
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

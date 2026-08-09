
const mockGetAnonSessionId = jest.fn(async () => 'anon-session-1');
jest.mock('@/lib/anonSession', () => ({
  getAnonSessionId: () => mockGetAnonSessionId(),
}));

const mockGetLatestCartoon = jest.fn();
jest.mock('@/lib/localCartoon', () => ({
  getLatestCartoon: () => mockGetLatestCartoon(),
}));

const mockApiRequest = jest.fn();
jest.mock('@/lib/api', () => ({
  API_ORIGIN: 'http://api.test',
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

import { claimAnonymousSession, reclaimAnonymousSession } from './postSignupClaim';

const IDENTITY = { species: 'dog', confidence: 0.9, breedGuess: null, baseColor: null };
const CARTOON = { jobId: 'job-1', uri: 'file:///c/job-1.png', createdAt: '2026-07-25T10:00:00.000Z' };

describe('claimAnonymousSession (#439)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    mockGetAnonSessionId.mockClear();
    mockApiRequest.mockReset();
    mockGetLatestCartoon.mockReset();
    mockApiRequest.mockResolvedValue({ enqueued: 0, alreadyEvaluated: false, reclaimed: 2 });
    mockGetLatestCartoon.mockResolvedValue(CARTOON);
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ id: 'job-1', status: 'done', identity: IDENTITY }),
    })) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('amarra a sessão anônima à conta e devolve a identidade medida na foto', async () => {
    const result = await claimAnonymousSession('token-1');

    expect(mockApiRequest).toHaveBeenCalledWith(
      '/onboarding/signup-mini-set',
      'token-1',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ anonSessionId: 'anon-session-1' }) }),
    );
    expect(result).toEqual({ reclaimed: 2, identity: IDENTITY, alreadyEvaluated: false });
  });

  it.each([
    ['primeira chamada sem pet com avatar: presente CONTINUA de pé', { enqueued: 0, alreadyEvaluated: false }],
    ['presente já entregue antes: acabou, não chamar mais', { enqueued: 0, alreadyEvaluated: true }],
    ['presente entregue agora', { enqueued: 1, alreadyEvaluated: false }],
  ])('%s — o reclaim acontece igual, e alreadyEvaluated chega intacto', async (_label, giftState) => {
    mockApiRequest.mockResolvedValue({ ...giftState, reclaimed: 3 });

    const result = await claimAnonymousSession('token-1');

    expect(result.reclaimed).toBe(3);
    expect(result.alreadyEvaluated).toBe(giftState.alreadyEvaluated);
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it('busca a identidade pelo jobId do cartoon salvo no device', async () => {
    await claimAnonymousSession('token-1');

    expect(globalThis.fetch).toHaveBeenCalledWith('http://api.test/generation/job-1');
  });

  it('amarra as gerações mesmo quando não há cartoon para tirar identidade', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);

    const result = await claimAnonymousSession('token-1');

    expect(mockApiRequest).toHaveBeenCalled();
    expect(result).toEqual({ reclaimed: 2, identity: null, alreadyEvaluated: false });
  });

  it('reclaim que falha não derruba o passo: segue, devolve a identidade e NÃO fecha o presente', async () => {
    mockApiRequest.mockRejectedValue(new Error('rede'));

    const result = await claimAnonymousSession('token-1');

    expect(result).toEqual({ reclaimed: 0, identity: IDENTITY, alreadyEvaluated: false });
  });

  it('job que não responde vira identidade nula, nunca exceção', async () => {
    globalThis.fetch = jest.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;

    await expect(claimAnonymousSession('token-1')).resolves.toEqual({
      reclaimed: 2, identity: null, alreadyEvaluated: false,
    });
  });

  it('rede caída no meio vira identidade nula, nunca exceção', async () => {
    globalThis.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;

    await expect(claimAnonymousSession('token-1')).resolves.toEqual({
      reclaimed: 2, identity: null, alreadyEvaluated: false,
    });
  });

  it('job sem identidade (vision não reconheceu) devolve null sem inventar espécie', async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ id: 'job-1', status: 'done', identity: null }),
    })) as unknown as typeof fetch;

    const result = await claimAnonymousSession('token-1');

    expect(result.identity).toBeNull();
  });
});

describe('reclaimAnonymousSession (#499)', () => {
  beforeEach(() => {
    mockGetAnonSessionId.mockClear();
    mockApiRequest.mockReset();
  });

  it('devolve a resposta do servidor por inteiro, reason incluído', async () => {
    mockApiRequest.mockResolvedValue({
      enqueued: 0, alreadyEvaluated: false, reclaimed: 1, reason: 'no_consented_source',
    });

    const result = await reclaimAnonymousSession('token-1');

    expect(result).toEqual({
      enqueued: 0, alreadyEvaluated: false, reclaimed: 1, reason: 'no_consented_source',
    });
  });

  it('rede caída vira "nada mudou", nunca "encerrado"', async () => {
    mockApiRequest.mockRejectedValue(new Error('offline'));

    const result = await reclaimAnonymousSession('token-1');

    expect(result).toEqual({ enqueued: 0, alreadyEvaluated: false, reclaimed: 0 });
  });
});

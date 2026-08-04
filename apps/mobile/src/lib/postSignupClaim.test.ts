// #439 — o passo pós-signup fora do funil. Dentro do funil a identidade da vision ainda está no
// `useOnboardingStore`; na casa anônima (sessão de RETORNO) o store está vazio, porque ele é
// memória pura e o cold start o apagou. Era isso que deixava o tutor autenticado e SEM PET.
//
// A lei deste módulo: NADA aqui lança. Falhar depois do signup não pode virar tela de erro — a
// conta já existe, e o tutor tem o cartoon dele na mão.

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
    // #457: o padrão dos testes é a resposta REAL da primeira chamada depois do conserto do
    // servidor — `enqueued: 0` porque o pet ainda não tem avatar neste instante do funil, e
    // `alreadyEvaluated: FALSE` porque isso não queima mais o presente. O valor anterior
    // (`alreadyEvaluated: true`) descrevia o DEFEITO, não o conserto: hoje ele significaria "o
    // presente já saiu antes", que não é o que acontece aqui.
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

  // #457/#499 · AS TRÊS COMBINAÇÕES DO CONTRATO, e o que esta cerca afirma é que o app é
  // AGNÓSTICO a elas NO RECLAIM — mas não mais cego a `alreadyEvaluated`: desde a #499,
  // `usePostSignupClaim` lê esse campo para decidir se vale fazer uma SEGUNDA chamada depois do
  // seed. Um `alreadyEvaluated` que chegasse trocado (por exemplo, sempre `false`) faria o app
  // repetir a chamada mesmo depois do servidor ter fechado o assunto — o laço que o contrato
  // proíbe (`docs/backend/generation-funnel-contract.md` §6.1, #494).
  it.each([
    ['primeira chamada sem pet com avatar: presente CONTINUA de pé', { enqueued: 0, alreadyEvaluated: false }],
    ['presente já entregue antes: acabou, não chamar mais', { enqueued: 0, alreadyEvaluated: true }],
    ['presente entregue agora', { enqueued: 1, alreadyEvaluated: false }],
  ])('%s — o reclaim acontece igual, e alreadyEvaluated chega intacto', async (_label, giftState) => {
    mockApiRequest.mockResolvedValue({ ...giftState, reclaimed: 3 });

    const result = await claimAnonymousSession('token-1');

    expect(result.reclaimed).toBe(3);
    expect(result.alreadyEvaluated).toBe(giftState.alreadyEvaluated);
    // Uma chamada, sempre. O contrato avisa em letra maiúscula para não ficar em laço.
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  // A identidade vem do jobId do cartoon salvo (#339) — não do store em memória, que é a
  // causa-raiz do buraco, e não de um endpoint novo: `GET /generation/:id` é o mesmo poll do funil.
  it('busca a identidade pelo jobId do cartoon salvo no device', async () => {
    await claimAnonymousSession('token-1');

    expect(globalThis.fetch).toHaveBeenCalledWith('http://api.test/generation/job-1');
  });

  // O reclaim vem PRIMEIRO e não depende do resto: mesmo sem identidade, as gerações já ficam
  // amarradas ao titular — é o que lhe dá o direito de pedir a exclusão delas. Mesma ordem do
  // servidor, pelo mesmo motivo.
  it('amarra as gerações mesmo quando não há cartoon para tirar identidade', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);

    const result = await claimAnonymousSession('token-1');

    expect(mockApiRequest).toHaveBeenCalled();
    expect(result).toEqual({ reclaimed: 2, identity: null, alreadyEvaluated: false });
  });

  // `alreadyEvaluated` continua `false` numa falha de rede — nunca `true`: uma falha não pode se
  // disfarçar de "acabou para sempre" e fechar a porta que a segunda chamada da #499 ainda pode
  // abrir mais tarde.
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

/**
 * `reclaimAnonymousSession` sozinho — é ESTA função que `usePostSignupClaim` chama de novo depois
 * do seed (#499), então ela precisa devolver a avaliação INTEIRA (`enqueued`/`reason` incluídos),
 * não só `reclaimed` como antes da #499.
 */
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

  // Rede caída não pode virar "presente encerrado" — só uma tentativa futura pode fechar isso de
  // verdade. `alreadyEvaluated: true` aqui travaria a segunda chamada da #499 por um motivo que
  // nada tem a ver com o presente em si.
  it('rede caída vira "nada mudou", nunca "encerrado"', async () => {
    mockApiRequest.mockRejectedValue(new Error('offline'));

    const result = await reclaimAnonymousSession('token-1');

    expect(result).toEqual({ enqueued: 0, alreadyEvaluated: false, reclaimed: 0 });
  });
});

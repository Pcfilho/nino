import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

// #341 / contrato §2 + §7 item 5: a identidade da vision (#333) atravessando o poll até o hook.
// Antes desta issue o hook nem devolvia `identity` — o campo existia na API e no tipo
// compartilhado e nenhum código de mobile o lia. Estes testes fixam as regras MEDIDAS do
// contrato, não as adivinhadas.
//
// Arquivo separado do useGeneration.test.ts pela MESMA razão registrada no
// useGeneration.degraded.test.ts: os testes de poll daquele arquivo deixam o ambiente de act()
// do React sujo, e qualquer render novo depois deles nunca commita (result.current fica null).
// Isolar é mais barato que consertar aquele legado.
jest.mock('@/lib/anonSession', () => ({
  getAnonSessionId: jest.fn(async () => 'anon-session-test'),
}));
jest.mock('@/lib/appCheck', () => ({
  AppCheckAttestationError: class AppCheckAttestationError extends Error {
    readonly code = 'app-check/attestation-failed';
  },
  getAppCheckToken: jest.fn(async () => 'app-check-token'),
  isAppCheckAttestationError: (error: unknown) =>
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'app-check/attestation-failed',
}));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

import { useGeneration } from './useGeneration';

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

const consent = { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' };

const FULL_IDENTITY = {
  species: 'dog',
  breedGuess: 'vira-lata caramelo',
  baseColor: 'caramelo',
  coatLength: 'short',
  earType: 'floppy',
  faceShape: 'round',
  confidence: 0.91,
};

describe('useGeneration — identity da vision (#333/#341)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  async function pollOnce(job: Record<string, unknown>) {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-id' }) } as Response);
    mockFetch.mockResolvedValue({ ok: true, json: async () => job } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });
    await waitFor(() => expect(hook.result.current).not.toBeNull());
    await act(async () => {
      await hook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(hook.result.current.status).toBe(job.status), { timeout: 4000 });
    const identity = hook.result.current.identity;
    const status = hook.result.current.status;
    hook.unmount();
    client.clear();
    return { identity, status };
  }

  it('devolve a identidade inteira quando o job termina com pet reconhecido', async () => {
    const { identity } = await pollOnce({
      id: 'job-id',
      status: 'done',
      portraitUrl: 'http://x/heroi.png',
      error: null,
      identity: FULL_IDENTITY,
    });

    expect(identity).toEqual(FULL_IDENTITY);
  });

  it('aceita identidade com só os dois campos garantidos, sem quebrar nos opcionais nulos', async () => {
    // O stub da API entrega exatamente esta forma (contrato §9): `species` + `confidence`, todo o
    // resto `null`. É o caminho "tem identidade" mais pobre que produção pode devolver, e ele
    // precisa atravessar inteiro — quem consome trata campo a campo, nunca assume o conjunto.
    const { identity } = await pollOnce({
      id: 'job-id',
      status: 'done',
      portraitUrl: 'http://x/heroi.png',
      error: null,
      identity: {
        species: 'cat',
        breedGuess: null,
        baseColor: null,
        coatLength: null,
        earType: null,
        faceShape: null,
        confidence: 1,
      },
    });

    expect(identity?.species).toBe('cat');
    expect(identity?.confidence).toBe(1);
    expect(identity?.breedGuess).toBeNull();
    expect(identity?.baseColor).toBeNull();
    expect(identity?.coatLength).toBeNull();
    expect(identity?.earType).toBeNull();
    expect(identity?.faceShape).toBeNull();
  });

  it('devolve null quando a API não mandou identidade num job done (confiança abaixo do piso)', async () => {
    // `identity` é tudo-ou-nada (§2): confiança < 0.55, vision sem pet ou espécie nula fazem a
    // API devolver `null` INTEIRA. O mobile não recalcula o piso nem monta identidade parcial —
    // fazer isso seria inventar pet.
    const { identity } = await pollOnce({
      id: 'job-id',
      status: 'done',
      portraitUrl: 'http://x/heroi.png',
      error: null,
      identity: null,
    });

    expect(identity).toBeNull();
  });

  it('devolve null enquanto o job não terminou, mesmo que o corpo traga identidade', async () => {
    const { identity, status } = await pollOnce({
      id: 'job-id',
      status: 'processing',
      portraitUrl: null,
      error: null,
      stage: 'generating',
      identity: FULL_IDENTITY,
    });

    expect(status).toBe('processing');
    expect(identity).toBeNull();
  });

  it('devolve null em job failed, mesmo que o corpo traga identidade', async () => {
    const { identity } = await pollOnce({
      id: 'job-id',
      status: 'failed',
      portraitUrl: null,
      error: 'generation_failed',
      requestId: 'req-1',
      identity: FULL_IDENTITY,
    });

    expect(identity).toBeNull();
  });

  it('devolve null antes de qualquer job existir', async () => {
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });
    await waitFor(() => expect(hook.result.current).not.toBeNull());

    expect(hook.result.current.status).toBe('idle');
    expect(hook.result.current.identity).toBeNull();

    hook.unmount();
    client.clear();
  });
});

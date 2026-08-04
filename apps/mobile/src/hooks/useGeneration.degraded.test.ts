import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

// #344: os dois 429 do funil (cota com `code` vs burst sem `code`) e o `job.error` estreitado
// precisam sobreviver do wire até a UI. Arquivo separado do useGeneration.test.ts de propósito:
// os testes de poll de lá deixam o ambiente de act() do React sujo, e um render novo depois deles
// nunca commita (result.current fica null) — isolar é mais barato que consertar aquele legado.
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

describe('useGeneration — degradado do funil (#344)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  async function runFailedEnqueue(response: Partial<Response> & { status: number }) {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({ ok: false, ...response } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });
    await waitFor(() => expect(hook.result.current).not.toBeNull());
    await act(async () => {
      await hook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(hook.result.current.error?.status).toBe(response.status));
    const error = hook.result.current.error;
    hook.unmount();
    client.clear();
    return error;
  }

  it.each([
    ['acquisition', 'generation_acquisition_quota_exhausted'],
    ['regeneration', 'generation_regeneration_quota_exhausted'],
    ['session', 'generation_session_quota_exhausted'],
  ] as const)('preserva code/bucket/limit do 429 de cota (%s)', async (bucket, code) => {
    const error = await runFailedEnqueue({
      status: 429,
      json: async () => ({
        statusCode: 429,
        error: 'Too Many Requests',
        code,
        bucket,
        limit: 15,
        requestId: 'req-quota',
      }),
    });

    expect(error?.tooManyRequests).toEqual({
      kind: 'quota',
      body: expect.objectContaining({ code, bucket, limit: 15 }),
    });
    expect(error?.retryAfterSeconds).toBeNull();
  });

  it('preserva o Retry-After-generation do 429 de burst (header nomeado, não o padrão)', async () => {
    const error = await runFailedEnqueue({
      status: 429,
      headers: new Headers({ 'Retry-After-generation': '42', 'Retry-After': '999' }),
      json: async () => ({
        statusCode: 429,
        message: 'ThrottlerException: Too Many Requests',
        requestId: 'req-burst',
      }),
    });

    expect(error?.tooManyRequests?.kind).toBe('rate-limit');
    expect(error?.retryAfterSeconds).toBe(42);
  });

  it('429 de formato desconhecido não vira palpite: tooManyRequests fica null', async () => {
    const error = await runFailedEnqueue({
      status: 429,
      json: async () => ({ oops: true }),
    });

    expect(error?.status).toBe(429);
    expect(error?.tooManyRequests).toBeNull();
  });

  it('estreita job.error e expõe o estágio do job pro resto do funil', async () => {
    const jobFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    jobFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-guard' }) } as Response);
    jobFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'job-guard',
        status: 'failed',
        requestId: 'req-guard',
        portraitUrl: null,
        error: 'guard_no_pet',
      }),
    } as Response);
    globalThis.fetch = jobFetch as unknown as typeof fetch;
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });

    await act(async () => {
      await hook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(hook.result.current.error?.stage).toBe('job'), { timeout: 4000 });
    expect(hook.result.current.error).toMatchObject({
      jobErrorCode: 'guard_no_pet',
      // A API OMITE `stage` em failed (contrato §6) — `undefined` sai do hook como `null`.
      jobStage: null,
    });
    expect(hook.result.current.stage).toBeNull();

    hook.unmount();
    client.clear();
  });

  it('expõe o estágio do pipeline durante o processing (#345)', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-stage' }) } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'job-stage',
        status: 'processing',
        portraitUrl: null,
        error: null,
        stage: 'generating',
      }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });

    await act(async () => {
      await hook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(hook.result.current.stage).toBe('generating'), { timeout: 4000 });

    hook.unmount();
    client.clear();
  });
});

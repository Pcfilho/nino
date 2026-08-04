import { ANON_SESSION_HEADER } from '@nino/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import React from 'react';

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
const mockGetToken = jest.fn<Promise<string | null>, []>();
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: mockGetToken }),
}));

import { getAppCheckToken } from '@/lib/appCheck';

import { useGeneration } from './useGeneration';

const mockGetAppCheckToken = jest.mocked(getAppCheckToken);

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

describe('useGeneration', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
    mockGetToken.mockReset();
    mockGetToken.mockResolvedValue(null);
    mockGetAppCheckToken.mockReset();
    mockGetAppCheckToken.mockResolvedValue('app-check-token');
  });

  it('manda Bearer e preserva a sessão anônima no enqueue após o signup', async () => {
    mockGetToken.mockResolvedValue('clerk-session-token');
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-auth' }) } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'job-auth', status: 'done', portraitUrl: 'http://x/auth.png', error: null }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer clerk-session-token',
      'X-Firebase-AppCheck': 'app-check-token',
    });
    expect(JSON.parse(init.body as string)).toMatchObject({
      anonSessionId: 'anon-session-test',
    });
    unmount();
    client.clear();
  });

  it('classifica falha local de App Check como erro acionável de autorização', async () => {
    mockGetAppCheckToken.mockRejectedValue({ code: 'app-check/attestation-failed' });
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });

    await waitFor(() => {
      expect(result.current.status).toBe('failed');
      expect(result.current.error).toMatchObject({
        stage: 'enqueue',
        status: 401,
        requestId: null,
      });
    });

    unmount();
    client.clear();
  });

  it('trata 401 do guard como falha de attestation, não como erro genérico', async () => {
    globalThis.fetch = jest.fn(async () => ({ ok: false, status: 401 })) as unknown as typeof fetch;
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });

    await waitFor(() =>
      expect(result.current.error).toMatchObject({
        stage: 'enqueue',
        status: 401,
        requestId: null,
      }),
    );

    unmount();
    client.clear();
  });

  it('expõe jobId após enfileirar e reflete status done ao final do poll', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jobId: 'job-42' }),
    } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'job-42', status: 'done', portraitUrl: 'http://x/heroi.png', error: null }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });

    await waitFor(() => expect(result.current.status).toBe('done'), { timeout: 4000 });

    expect(result.current.jobId).toBe('job-42');
    expect(result.current.status).toBe('done');
    expect(result.current.portraitUrl).toBe('http://x/heroi.png');

    const [, enqueueInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(enqueueInit.body as string)).toMatchObject({
      anonSessionId: 'anon-session-test',
      mode: 'single',
    });
    // #403: a MESMA anon_session_id também como header — é o que dá ao servidor uma chave de
    // correlação disponível para todo request do funil, não só o de enqueue.
    expect(enqueueInit.headers).toMatchObject({ [ANON_SESSION_HEADER]: 'anon-session-test' });

    const [, pollInit] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect(pollInit.headers).toMatchObject({ [ANON_SESSION_HEADER]: 'anon-session-test' });

    unmount();
    client.clear();
  });

  it('mode=set: manda mode no enqueue e expõe portraits do job (#114)', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jobId: 'job-set-1' }),
    } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'job-set-1',
        status: 'done',
        portraitUrl: 'http://x/heroi.png',
        portraits: [
          { expression: 'heroi', url: 'http://x/heroi.png' },
          { expression: 'feliz', url: 'http://x/feliz.png' },
        ],
        error: null,
      }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'set', consent);
    });

    await waitFor(() => expect(result.current.status).toBe('done'), { timeout: 4000 });

    const [, enqueueInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(enqueueInit.body as string)).toMatchObject({ mode: 'set' });
    expect(result.current.portraits).toEqual([
      { expression: 'heroi', url: 'http://x/heroi.png' },
      { expression: 'feliz', url: 'http://x/feliz.png' },
    ]);

    unmount();
    client.clear();
  });

  it('manda consent no enqueue quando fornecido (#116)', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ jobId: 'job-consent-1' }),
    } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'job-consent-1', status: 'queued', portraitUrl: null, error: null }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });

    const [, enqueueInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(enqueueInit.body as string)).toMatchObject({ consent });

    unmount();
    client.clear();
  });

  it('preserva status, requestId e estágio do erro de enqueue e permite retry', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ message: 'app check rejected', requestId: 'req-403' }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useGeneration(), {
      wrapper: createWrapper(client),
    });

    await act(async () => {
      await result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(result.current.error?.stage).toBe('enqueue'));
    // Forma completa do GenerationFailure (#344) — outros consumidores do funil dependem dela.
    expect(result.current.error).toEqual({
      stage: 'enqueue',
      status: 403,
      requestId: 'req-403',
      message: 'app check rejected',
      tooManyRequests: null,
      retryAfterSeconds: null,
      jobErrorCode: null,
      jobStage: null,
    });

    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-retry' }) } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'job-retry', status: 'done', portraitUrl: 'http://x/retry.png', error: null }),
    } as Response);
    await act(async () => {
      await result.current.retry();
    });
    await waitFor(() => expect(result.current.status).toBe('done'), { timeout: 4000 });
    expect(mockFetch).toHaveBeenCalledTimes(3);

    unmount();
    client.clear();
  });

  it('distingue falha de poll de falha do pipeline', async () => {
    const pollFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    pollFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-poll' }) } as Response);
    pollFetch.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ message: 'gateway down', requestId: 'req-poll' }),
    } as Response);
    globalThis.fetch = pollFetch as unknown as typeof fetch;
    const pollClient = createTestClient();
    const pollHook = await renderHook(() => useGeneration(), { wrapper: createWrapper(pollClient) });

    await act(async () => {
      await pollHook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(pollHook.result.current.error?.stage).toBe('poll'), { timeout: 4000 });
    expect(pollHook.result.current.error).toMatchObject({ status: 502, requestId: 'req-poll' });
    pollHook.unmount();
    pollClient.clear();

    const jobFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    jobFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-failed' }) } as Response);
    jobFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'job-failed',
        status: 'failed',
        requestId: 'req-worker-failed',
        portraitUrl: null,
        error: 'guard rejected photo',
      }),
    } as Response);
    globalThis.fetch = jobFetch as unknown as typeof fetch;
    const jobClient = createTestClient();
    const jobHook = await renderHook(() => useGeneration(), { wrapper: createWrapper(jobClient) });

    await act(async () => {
      await jobHook.result.current.generate('data:image/png;base64,QUFB', 'pixar', 'single', consent);
    });
    await waitFor(() => expect(jobHook.result.current.error?.stage).toBe('job'), { timeout: 4000 });
    expect(jobHook.result.current.error).toMatchObject({
      stage: 'job',
      status: null,
      requestId: 'req-worker-failed',
      message: 'guard rejected photo',
    });
    jobHook.unmount();
    jobClient.clear();
  });
});

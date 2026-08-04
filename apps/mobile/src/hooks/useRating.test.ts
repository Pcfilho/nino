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

import { useRating } from './useRating';

const mockGetAppCheckToken = jest.mocked(getAppCheckToken);

function createTestClient() {
  return new QueryClient({
    defaultOptions: { mutations: { retry: false, gcTime: 0 } },
  });
}

function createWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return React.createElement(QueryClientProvider, { client }, children);
  };
}

describe('useRating', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
    mockGetToken.mockReset();
    mockGetToken.mockResolvedValue(null);
    mockGetAppCheckToken.mockReset();
    mockGetAppCheckToken.mockResolvedValue('app-check-token');
  });

  it('manda Bearer junto da sessão anônima para avaliar job criado antes do login', async () => {
    mockGetToken.mockResolvedValue('clerk-session-token');
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useRating(), { wrapper: createWrapper(client) });

    await act(async () => {
      await result.current.submit('job-pre-login', { expression: 'feliz', verdict: 'legal', tags: [] });
    });

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer clerk-session-token',
      'X-Firebase-AppCheck': 'app-check-token',
    });
    expect(JSON.parse(init.body as string)).toMatchObject({ anonSessionId: 'anon-session-test' });
    unmount();
    client.clear();
  });

  it('manda anonSessionId no body do POST de rating, junto com expression/verdict/tags', async () => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({}) } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useRating(), { wrapper: createWrapper(client) });

    await act(async () => {
      await result.current.submit('job-42', { expression: 'heroi', verdict: 'legal', tags: [] });
    });

    await waitFor(() => expect(result.current.submitted).toBe(true));

    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://localhost:8080/generation/job-42/rating');
    expect(JSON.parse(init.body as string)).toMatchObject({
      expression: 'heroi',
      verdict: 'legal',
      tags: [],
      anonSessionId: 'anon-session-test',
    });

    unmount();
    client.clear();
  });
  // Revisão do PR #419: o hook jogava `rating falhou (${status})` direto no JSX do reveal, e esta
  // rota é 429-ável (`@Throttle({ generation: … })` em generation.controller.ts). O status agora
  // viaja em campo; a tela só recebe chave de i18n.
  it.each([
    [429, 'rating.error.tooFast'],
    [500, 'generation.error.server'],
    [404, 'generation.error.server'],
  ])('falha %s vira chave de copy, nunca string com o status', async (status, expectedKey) => {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValue({ ok: false, status, json: async () => ({}) } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    const client = createTestClient();
    const { result, unmount } = await renderHook(() => useRating(), { wrapper: createWrapper(client) });

    await act(async () => {
      await result.current.submit('job-429', { expression: 'heroi', verdict: 'legal', tags: [] });
    });

    await waitFor(() => expect(result.current.errorKey).toBe(expectedKey));
    expect(result.current.errorKey).not.toMatch(String(status));
    // A mensagem crua continua viva pra Sentry/track, só não vai pra tela.
    expect(result.current.errorDetail).toContain(String(status));

    unmount();
    client.clear();
  });
});

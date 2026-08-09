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
  isAppCheckAttestationError: () => false,
}));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'token' }),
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

describe('useGeneration — petId no enqueue (#369)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  async function enqueueBody(petId?: string | null): Promise<Record<string, unknown>> {
    const mockFetch = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ jobId: 'job-id' }) } as Response);
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'job-id', status: 'queued', error: null }),
    } as Response);
    globalThis.fetch = mockFetch as unknown as typeof fetch;
    const client = createTestClient();
    const hook = await renderHook(() => useGeneration(), { wrapper: createWrapper(client) });
    await waitFor(() => expect(hook.result.current).not.toBeNull());
    await act(async () => {
      await hook.result.current.generate(
        'data:image/png;base64,QUFB',
        'pixar',
        'single',
        consent,
        petId,
      );
    });
    const [, init] = mockFetch.mock.calls[0]!;
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    hook.unmount();
    client.clear();
    return body;
  }

  it('manda o petId quando a captura veio do Perfil', async () => {
    const body = await enqueueBody('pet-1');

    expect(body.petId).toBe('pet-1');
  });

  it('não manda a chave petId no funil, onde ainda não existe pet', async () => {
    const body = await enqueueBody(null);

    expect('petId' in body).toBe(false);
  });

  it('não manda balde nenhum no corpo — quem classifica é o servidor', async () => {
    const body = await enqueueBody('pet-1');

    expect('bucket' in body).toBe(false);
    expect('budgetBucket' in body).toBe(false);
    expect(Object.keys(body).sort()).toEqual(
      ['anonSessionId', 'consent', 'mode', 'petId', 'photo', 'style'].sort(),
    );
  });
});

import { ANON_SESSION_HEADER } from '@nino/shared';

const mockGetAnonSessionId = jest.fn(async () => 'anon-session-test');
jest.mock('./anonSession', () => ({
  getAnonSessionId: () => mockGetAnonSessionId(),
}));

import { apiRequest } from './api';

describe('apiRequest — correlação de sessão (#403)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    mockGetAnonSessionId.mockReset();
    mockGetAnonSessionId.mockResolvedValue('anon-session-test');
  });

  it('manda a anon_session_id como header em toda chamada', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })) as unknown as typeof fetch;
    globalThis.fetch = mockFetch;

    await apiRequest('/pets', 'clerk-token');

    const [, init] = (mockFetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    // Assertivo no ARGUMENTO passado ao fetch — não numa chamada de SDK mockada: prova que o
    // header de verdade chega na requisição, não só que uma função foi "chamada" (cercas de
    // teste, doc §ponto-cego).
    expect(init.headers).toMatchObject({
      [ANON_SESSION_HEADER]: 'anon-session-test',
      Authorization: 'Bearer clerk-token',
    });
  });

  it('segue sem o header quando o Keychain falha — best-effort, nunca bloqueia a chamada real', async () => {
    mockGetAnonSessionId.mockRejectedValueOnce(new Error('secure store indisponível'));
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })) as unknown as typeof fetch;
    globalThis.fetch = mockFetch;

    await expect(apiRequest('/pets', 'clerk-token')).resolves.toEqual({ ok: true });

    const [, init] = (mockFetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(init.headers).not.toHaveProperty(ANON_SESSION_HEADER);
  });
});

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
}));

import type { getAnonSessionId as GetAnonSessionId } from './anonSession';

// `cached` vive no closure do módulo — precisa de um require() novo por teste (não só
// jest.resetModules(), que não afeta o binding estático já resolvido) pra provar
// persistência vs. cache em memória de forma isolada.
function freshGetAnonSessionId(): typeof GetAnonSessionId {
  jest.resetModules();
  return require('./anonSession').getAnonSessionId;
}

describe('getAnonSessionId', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('gera um id novo e persiste no SecureStore quando não existe', async () => {
    const id = await freshGetAnonSessionId()();

    expect(id).toBeTruthy();
    expect(mockStore.get('nino_anon_session_id')).toBe(id);
  });

  it('reusa o id já persistido no SecureStore', async () => {
    mockStore.set('nino_anon_session_id', 'existing-id');

    const id = await freshGetAnonSessionId()();

    expect(id).toBe('existing-id');
  });

  it('não gera um novo id a cada chamada (cache em memória)', async () => {
    const getAnonSessionId = freshGetAnonSessionId();

    const first = await getAnonSessionId();
    const second = await getAnonSessionId();

    expect(second).toBe(first);
  });
});

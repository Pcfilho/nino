const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
}));

import type {
  hasSeenPermissionWarmUp as HasSeenPermissionWarmUp,
  markSeenPermissionWarmUp as MarkSeenPermissionWarmUp,
} from './permissionWarmUp';

// `cache` vive no closure do módulo — precisa de um require() novo por teste (mesmo padrão do
// reviewPrompt.test.ts/anonSession.test.ts) pra provar persistência vs. cache em memória isolada.
function freshPermissionWarmUp(): {
  hasSeenPermissionWarmUp: typeof HasSeenPermissionWarmUp;
  markSeenPermissionWarmUp: typeof MarkSeenPermissionWarmUp;
} {
  jest.resetModules();
  return require('./permissionWarmUp');
}

describe('permissionWarmUp', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('retorna false quando o warm-up de um tipo de permissão nunca foi visto nesta instalação', async () => {
    const { hasSeenPermissionWarmUp } = freshPermissionWarmUp();

    expect(await hasSeenPermissionWarmUp('camera')).toBe(false);
  });

  it('marca e persiste que o warm-up de um tipo foi visto, sem afetar outros tipos', async () => {
    const { hasSeenPermissionWarmUp, markSeenPermissionWarmUp } = freshPermissionWarmUp();

    await markSeenPermissionWarmUp('notifications');

    expect(mockStore.get('nino_permission_warmup_seen_v1:notifications')).toBe('true');
    expect(await hasSeenPermissionWarmUp('notifications')).toBe(true);
    expect(await hasSeenPermissionWarmUp('camera')).toBe(false);
    expect(await hasSeenPermissionWarmUp('photoLibrary')).toBe(false);
  });

  it('reusa o valor persistido entre instâncias novas do módulo (sobrevive ao reload do bundle)', async () => {
    await freshPermissionWarmUp().markSeenPermissionWarmUp('photoLibrary');

    expect(await freshPermissionWarmUp().hasSeenPermissionWarmUp('photoLibrary')).toBe(true);
  });

  it('não reconsulta o AsyncStorage a cada chamada pro mesmo tipo (cache em memória)', async () => {
    const { hasSeenPermissionWarmUp } = freshPermissionWarmUp();

    await hasSeenPermissionWarmUp('camera');
    mockStore.set('nino_permission_warmup_seen_v1:camera', 'true');

    expect(await hasSeenPermissionWarmUp('camera')).toBe(false);
  });
});

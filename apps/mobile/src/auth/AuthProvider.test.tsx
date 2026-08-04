// `AuthProvider.tsx` importa `@clerk/expo`/`@clerk/expo/token-cache` no topo do arquivo — mesmo
// só exercitando `resolveDevBypassAuth` (não renderiza `<ClerkProvider>`), o SDK real abre
// keychain/armazenamento nativo no import e deixa o processo do Jest pendurado (sem
// `--detectOpenHandles` reproduzido: suite passa, mas o worker nunca sai). Mesmo mock que
// `capture.test.tsx` já usa pro mesmo pacote.
jest.mock('@clerk/expo', () => ({
  // Nunca invocado neste arquivo (só o branch SEM publishable key é exercitado) — só precisa
  // existir pro import de `AuthProvider.tsx` resolver sem carregar o SDK real.
  ClerkProvider: (props: { children: unknown }) => props.children,
  useAuth: () => ({ userId: null, isLoaded: true, getToken: jest.fn(), signOut: jest.fn() }),
}));
jest.mock('@clerk/expo/token-cache', () => ({ tokenCache: {} }));

import { resolveDevBypassAuth } from './AuthProvider';

// #192: `resolveDevBypassAuth` é a MESMA decisão que `apps/api/src/auth/clerk-auth.guard.ts`
// já toma do lado servidor (par de env dedicado, obrigatório os DOIS juntos, nunca em build de
// release) — extraída em função pura pra não precisar montar `<ClerkProvider>` real só pra
// testar a trava. `__DEV__` é global do bundler (RN/Jest o definem como `true` por padrão); os
// testes que verificam a metade "produção" o sobrescrevem e restauram no `afterEach`.
describe('resolveDevBypassAuth (#192)', () => {
  const ORIGINAL_TOKEN = process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN;
  const ORIGINAL_USER_ID = process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID;
  const ORIGINAL_DEV = __DEV__;

  afterEach(() => {
    process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN = ORIGINAL_TOKEN;
    process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID = ORIGINAL_USER_ID;
    (global as any).__DEV__ = ORIGINAL_DEV;
  });

  it('sem nenhuma das duas envs, não há bypass (o caminho hoje, sem apps/mobile/.env)', () => {
    delete process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN;
    delete process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID;

    expect(resolveDevBypassAuth()).toBeNull();
  });

  it.each([
    ['só o token', 'qa-local-dev-bypass-token-nino-lupa-2026', undefined],
    ['só o userId', undefined, 'user_qa_local_dev'],
  ] as const)('%s sozinho não ativa — o par é obrigatório, mesma regra da API', (_label, token, userId) => {
    if (token) process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN = token;
    else delete process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN;
    if (userId) process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID = userId;
    else delete process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID;

    expect(resolveDevBypassAuth()).toBeNull();
  });

  it('com o par completo, em dev, devolve user estável e getToken com o token fixo', async () => {
    process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN = 'qa-local-dev-bypass-token-nino-lupa-2026';
    process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID = 'user_qa_local_dev';

    const auth = resolveDevBypassAuth();

    expect(auth).not.toBeNull();
    expect(auth?.user).toEqual({ id: 'user_qa_local_dev' });
    expect(auth?.loading).toBe(false);
    await expect(auth?.getToken()).resolves.toBe('qa-local-dev-bypass-token-nino-lupa-2026');
  });

  it('fora de __DEV__ (build de release), o par completo NÃO ativa o bypass', () => {
    process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN = 'qa-local-dev-bypass-token-nino-lupa-2026';
    process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID = 'user_qa_local_dev';
    (global as any).__DEV__ = false;

    expect(resolveDevBypassAuth()).toBeNull();
  });
});

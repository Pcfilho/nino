import { ClerkProvider, useAuth as useClerkAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { identifyWithSession, resetAnalytics } from '@/lib/analytics';

interface AuthContextValue {
  user: { id: string } | null;
  loading: boolean;
  getToken: () => Promise<string | null>;
  // Encerra a sessão Clerk. Não navega e não apaga nada local (o cartoon salvo em
  // `localCartoon.ts` é do tutor, não da conta): quem decide para onde o app vai depois é
  // `useSessionGate`, que reage sozinho a `user` virando `null` (`(tabs)/_layout.tsx`).
  signOut: () => Promise<void>;
}

const noAuth: AuthContextValue = {
  user: null,
  loading: false,
  getToken: async () => null,
  signOut: async () => undefined,
};
const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * #192: QA local sem `apps/mobile/.env` (só `.env.example`, sem `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`)
 * caía sempre em `noAuth` — `user` fixo em `null`, então nenhum hook de dado (`usePetProfile`,
 * `useCreatePetProfile`, ...) chegava a chamar a API real, mesmo com pets já existindo no banco.
 *
 * O lado API já resolve o MESMO problema com um par de env dedicado
 * (`CLERK_AUTH_DEV_BYPASS_TOKEN` + `CLERK_AUTH_DEV_USER_ID`, `clerk-auth.guard.ts:63-69`): o
 * cliente manda o token fixo como Bearer, o guard faz JIT do usuário, e o BOOT recusa subir com
 * esse bypass em produção (`config/env.ts`). Esta função copia o mesmo padrão pro mobile — não
 * inventa um segundo.
 *
 * `__DEV__` é a segunda metade da trava, e importa mesmo com as duas envs fora de todo profile de
 * `eas.json` hoje: se algum dia entrarem lá por engano, o app ainda não usaria o bypass fora de um
 * bundle de desenvolvimento — a mesma defesa em duas camadas do lado API (env dedicada +
 * `NODE_ENV=production` recusando o boot).
 */
export function resolveDevBypassAuth(): AuthContextValue | null {
  if (!__DEV__) return null;
  const token = process.env.EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN;
  const userId = process.env.EXPO_PUBLIC_AUTH_DEV_USER_ID;
  if (!token || !userId) return null;
  return {
    user: { id: userId },
    loading: false,
    getToken: async () => token,
    signOut: async () => undefined,
  };
}

function ClerkAuthBridge({ children }: { children: ReactNode }) {
  const { userId, isLoaded, getToken, signOut } = useClerkAuth();
  useEffect(() => {
    if (!isLoaded) return;
    if (userId) identifyWithSession(userId);
    else resetAnalytics();
  }, [isLoaded, userId]);
  return (
    <AuthContext.Provider
      value={{ user: userId ? { id: userId } : null, loading: !isLoaded, getToken, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) {
    const value = resolveDevBypassAuth() ?? noAuth;
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
  }
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkAuthBridge>{children}</ClerkAuthBridge>
    </ClerkProvider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return context;
}

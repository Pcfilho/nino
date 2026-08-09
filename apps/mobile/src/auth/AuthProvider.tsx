import { ClerkProvider, useAuth as useClerkAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { identifyWithSession, resetAnalytics } from '@/lib/analytics';

interface AuthContextValue {
  user: { id: string } | null;
  loading: boolean;
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const noAuth: AuthContextValue = {
  user: null,
  loading: false,
  getToken: async () => null,
  signOut: async () => undefined,
};
const AuthContext = createContext<AuthContextValue | null>(null);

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

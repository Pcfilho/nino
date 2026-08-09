import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { useAnonReturn, type AnonReturnDestination } from '@/hooks/useAnonReturn';

export type SessionGate =
  | { status: 'waiting' }
  | { status: 'redirect'; href: AnonReturnDestination }
  | { status: 'allowed' };

export function useSessionGate(): SessionGate {
  const auth = useAuth();
  const anonymous = !auth.loading && !auth.user;
  const anon = useAnonReturn(anonymous);

  if (auth.loading) return { status: 'waiting' };
  if (!auth.user) {
    if (anon.resolving) return { status: 'waiting' };
    return { status: 'redirect', href: anon.destination };
  }
  return { status: 'allowed' };
}

export function sessionGateFallback(gate: Exclude<SessionGate, { status: 'allowed' }>) {
  if (gate.status === 'waiting') return null;
  return <Redirect href={gate.href} />;
}

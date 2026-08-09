import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { useAnonReturn } from '@/hooks/useAnonReturn';
import { usePetProfile } from '@/hooks/queries/usePetProfile';

export default function Index() {
  const auth = useAuth();
  const profile = usePetProfile();
  const anonymous = !auth.loading && !auth.user;
  const orphaned = !auth.loading && Boolean(auth.user) && !profile.isLoading && !profile.data;
  const anon = useAnonReturn(anonymous || orphaned);

  if (auth.loading) return null;
  if (!auth.user) {
    if (anon.resolving) return null;
    return <Redirect href={anon.destination} />;
  }
  if (profile.isLoading) return null;
  if (profile.data) return <Redirect href="/daily-digest" />;

  if (anon.resolving) return null;
  if (anon.destination === '/anon-home') return <Redirect href="/anon-home" />;
  return <Redirect href="/onboarding" />;
}

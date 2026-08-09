import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { usePostSignupClaim } from '@/hooks/usePostSignupClaim';
import { AnonHomeScreen } from '@/screens/AnonHome';

export default function AnonHomeRoute() {
  const { user } = useAuth();
  const { skipResume } = useLocalSearchParams<{ skipResume?: string | string[] }>();
  const { claim } = usePostSignupClaim();
  const profile = usePetProfile();

  const runClaim = useCallback(() => {
    void (async () => {
      const result = await claim();
      if (result !== 'seeded') return;
      router.replace('/nino-interview');
    })();
  }, [claim]);

  const reconciledRef = useRef(false);
  useEffect(() => {
    if (!user || profile.isLoading || profile.error || profile.data) return;
    if (reconciledRef.current) return;
    reconciledRef.current = true;
    runClaim();
  }, [profile.data, profile.error, profile.isLoading, runClaim, user]);

  return (
    <AnonHomeScreen
      showSignupInvite={!user}
      resumePendingGeneration={skipResume !== '1'}
      onSignupCompleted={runClaim}
    />
  );
}

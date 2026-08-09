import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { useSeedPetFromOnboarding } from '@/hooks/queries/useOnboarding';
import { petProfileKeys } from '@/hooks/queries/usePetProfile';
import { trackWithSession } from '@/lib/analytics';
import { reclaimAnonymousSession } from '@/lib/postSignupClaim';
import { queryClient } from '@/lib/queryClient';

function petSeedFailureReason(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'unauthenticated' || error.code === 'missing_species')
  ) {
    return error.code;
  }
  return 'request_failed';
}

const RECLAIM_NAVIGATION_BUDGET_MS = 4000;

async function claimAnonymousGenerationsIntoAccount(
  getToken: () => Promise<string | null>,
): Promise<void> {
  const token = await getToken().catch(() => null);
  if (!token) return;
  await reclaimAnonymousSession(token);
  void queryClient.invalidateQueries({ queryKey: petProfileKeys.all() });
}

export function usePostSignupSeed(signedUp: boolean) {
  const { user: authUser, getToken } = useAuth();
  const { seed: seedPetFromOnboarding } = useSeedPetFromOnboarding();
  const [petSeedFailed, setPetSeedFailed] = useState(false);

  const seedTriggeredRef = useRef(false);
  useEffect(() => {
    if (!signedUp || !authUser || seedTriggeredRef.current) return;
    seedTriggeredRef.current = true;
    setPetSeedFailed(false);
    void (async () => {
      let seeded = false;
      try {
        await seedPetFromOnboarding();
        seeded = true;
      } catch (error) {
        trackWithSession('pet_seed_failed', { reason: petSeedFailureReason(error) });
        setPetSeedFailed(true);
      }
      const reclaiming = claimAnonymousGenerationsIntoAccount(getToken);
      let budgetTimer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        reclaiming,
        new Promise((resolve) => {
          budgetTimer = setTimeout(resolve, RECLAIM_NAVIGATION_BUDGET_MS);
        }),
      ]);
      clearTimeout(budgetTimer);
      if (seeded) router.replace('/nino-interview');
    })();
  }, [signedUp, authUser, seedPetFromOnboarding, getToken]);

  return { petSeedFailed };
}

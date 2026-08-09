import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { useSeedPetFromOnboarding } from '@/hooks/queries/useOnboarding';
import { trackWithSession } from '@/lib/analytics';
import { claimAnonymousSession, reclaimAnonymousSession } from '@/lib/postSignupClaim';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

export type PostSignupClaimStatus =
  | 'idle'
  | 'claiming'
  | 'seeded'
  | 'no_identity'
  | 'failed'
  | 'skipped';

export function usePostSignupClaim() {
  const { getToken } = useAuth();
  const setVisionIdentity = useOnboardingStore((state) => state.setVisionIdentity);
  const { seed } = useSeedPetFromOnboarding();
  const [status, setStatus] = useState<PostSignupClaimStatus>('idle');
  const claimedRef = useRef(false);

  const claim = useCallback(async (): Promise<PostSignupClaimStatus> => {
    if (claimedRef.current) return 'skipped';
    claimedRef.current = true;
    setStatus('claiming');

    const fail = (): PostSignupClaimStatus => {
      claimedRef.current = false;
      setStatus('failed');
      return 'failed';
    };

    const token = await getToken();
    if (!token) {
      return fail();
    }

    let claimed: Awaited<ReturnType<typeof claimAnonymousSession>>;
    try {
      claimed = await claimAnonymousSession(token);
    } catch {
      return fail();
    }
    const { reclaimed, identity, alreadyEvaluated } = claimed;
    trackWithSession('post_signup_claim', {
      reclaimed,
      has_identity: identity !== null,
    });

    if (!identity) {
      setStatus('no_identity');
      return 'no_identity';
    }

    setVisionIdentity(identity);
    try {
      await seed({ species: identity.species });
    } catch {
      return fail();
    }

    if (!alreadyEvaluated) {
      try {
        const evaluation = await reclaimAnonymousSession(token);
        trackWithSession('post_signup_gift_evaluated', {
          enqueued: evaluation.enqueued,
          already_evaluated: evaluation.alreadyEvaluated,
          reason: evaluation.reason ?? null,
        });
      } catch {
      }
    }

    setStatus('seeded');
    return 'seeded';
  }, [getToken, seed, setVisionIdentity]);

  return { claim, status };
}

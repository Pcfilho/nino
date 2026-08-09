import { useEffect, useRef } from 'react';

import type { useGeneration } from '@/hooks/useGeneration';
import { trackWithSession } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

type VisionIdentity = ReturnType<typeof useGeneration>['identity'];

export function useVisionIdentitySync(polledJobId: string | null, identity: VisionIdentity) {
  const setVisionIdentity = useOnboardingStore((state) => state.setVisionIdentity);
  const identityJobRef = useRef<string | null>(null);
  const trackedIdentityJobRef = useRef<string | null>(null);

  useEffect(() => {
    if (!polledJobId) return;
    if (identityJobRef.current !== polledJobId) {
      identityJobRef.current = polledJobId;
      setVisionIdentity(null);
    }
    if (!identity) return;
    setVisionIdentity(identity);
    if (trackedIdentityJobRef.current === polledJobId) return;
    trackedIdentityJobRef.current = polledJobId;
    trackWithSession('vision_identity_received', {
      generation_job_id: polledJobId,
      species: identity.species,
      confidence: identity.confidence,
      has_breed_guess: identity.breedGuess !== null,
      has_base_color: identity.baseColor !== null,
      has_coat_length: identity.coatLength !== null,
    });
  }, [identity, polledJobId, setVisionIdentity]);
}

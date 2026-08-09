import type { GenerationPetIdentity, SignupMiniSetResponse } from '@nino/shared';

import { API_ORIGIN, apiRequest } from './api';
import { getAnonSessionId } from './anonSession';
import { getLatestCartoon } from './localCartoon';

export interface PostSignupClaim {
  reclaimed: number;
  identity: GenerationPetIdentity | null;
  alreadyEvaluated: boolean;
}

const NO_GIFT_ON_FAILURE: SignupMiniSetResponse = { enqueued: 0, alreadyEvaluated: false, reclaimed: 0 };

export async function reclaimAnonymousSession(token: string): Promise<SignupMiniSetResponse> {
  try {
    const anonSessionId = await getAnonSessionId();
    return await apiRequest<SignupMiniSetResponse>('/onboarding/signup-mini-set', token, {
      method: 'POST',
      body: JSON.stringify({ anonSessionId }),
    });
  } catch {
    return NO_GIFT_ON_FAILURE;
  }
}

async function identityFromLatestCartoon(): Promise<GenerationPetIdentity | null> {
  try {
    const cartoon = await getLatestCartoon();
    if (!cartoon) return null;
    const response = await fetch(`${API_ORIGIN}/generation/${cartoon.jobId}`);
    if (!response.ok) return null;
    const job = (await response.json()) as { identity?: GenerationPetIdentity | null };
    return job.identity ?? null;
  } catch {
    return null;
  }
}

export async function claimAnonymousSession(token: string): Promise<PostSignupClaim> {
  const evaluation = await reclaimAnonymousSession(token);
  const identity = await identityFromLatestCartoon();
  return { reclaimed: evaluation.reclaimed, identity, alreadyEvaluated: evaluation.alreadyEvaluated };
}

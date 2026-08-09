import * as StoreReview from 'expo-store-review';

import { trackWithSession } from '@/lib/analytics';
import { hasPromptedForReview, markPromptedForReview } from '@/lib/reviewPrompt';
import { isReviewPromptBlockedFor } from '@/stores/useReviewPromptGateStore';


export const SATISFACTION_GESTURES = ['rating_positive', 'shared', 'saved'] as const;
export type SatisfactionGesture = (typeof SATISFACTION_GESTURES)[number];

let promptedThisSession = false;

export async function requestReviewForGesture(
  gesture: SatisfactionGesture,
  jobId: string | null,
): Promise<void> {
  if (isReviewPromptBlockedFor(jobId)) return;
  if (promptedThisSession) return;
  promptedThisSession = true;

  try {
    if (await hasPromptedForReview()) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    await StoreReview.requestReview();
    await markPromptedForReview();
    trackWithSession('store_review_prompted', { gesture, generation_job_id: jobId });
  } catch {
  }
}

export function resetReviewPromptSessionForTests(): void {
  promptedThisSession = false;
}

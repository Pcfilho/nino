import { create } from 'zustand';


export const REVIEW_PROMPT_BLOCK_REASONS = ['negative-likeness'] as const;
export type ReviewPromptBlockReason = (typeof REVIEW_PROMPT_BLOCK_REASONS)[number];

type BlockedJobKey = string | null;

interface ReviewPromptGateState {
  blockedJobs: ReadonlyMap<BlockedJobKey, ReviewPromptBlockReason>;
  blockReviewPrompt: (reason: ReviewPromptBlockReason, jobId: BlockedJobKey) => void;
  releaseReviewPrompt: (jobId: BlockedJobKey) => void;
  resetReviewPromptGate: () => void;
}

const EMPTY: ReadonlyMap<BlockedJobKey, ReviewPromptBlockReason> = new Map();

export const useReviewPromptGateStore = create<ReviewPromptGateState>((set) => ({
  blockedJobs: EMPTY,
  blockReviewPrompt: (reason, jobId) =>
    set((state) => {
      if (state.blockedJobs.has(jobId)) return state;
      return { blockedJobs: new Map(state.blockedJobs).set(jobId, reason) };
    }),
  releaseReviewPrompt: (jobId) =>
    set((state) => {
      if (!state.blockedJobs.has(jobId)) return state;
      const next = new Map(state.blockedJobs);
      next.delete(jobId);
      return { blockedJobs: next };
    }),
  resetReviewPromptGate: () => set({ blockedJobs: EMPTY }),
}));

function blockedFor(state: ReviewPromptGateState, jobId: BlockedJobKey): boolean {
  return state.blockedJobs.has(jobId);
}

export const selectReviewPromptBlockedFor =
  (jobId: BlockedJobKey) =>
  (state: ReviewPromptGateState): boolean =>
    blockedFor(state, jobId);

export function isReviewPromptBlockedFor(jobId: BlockedJobKey): boolean {
  return blockedFor(useReviewPromptGateStore.getState(), jobId);
}

export function reviewPromptBlockReasonFor(jobId: BlockedJobKey): ReviewPromptBlockReason | null {
  return useReviewPromptGateStore.getState().blockedJobs.get(jobId) ?? null;
}

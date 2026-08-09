import { useCallback, useEffect, useRef, useState } from 'react';

import type { GenerationFailure } from '@/lib/generationErrors';
import { getCartoon, saveCartoon, type LocalCartoon } from '@/lib/localCartoon';
import {
  clearPendingGeneration,
  getPendingGeneration,
  markGenerationPending,
} from '@/lib/pendingGeneration';


type GenerationStatus = 'idle' | 'queued' | 'processing' | 'done' | 'failed';

interface UseGenerationContinuityArgs {
  status: GenerationStatus;
  jobId: string | null;
  portraitUrl: string | null;
  error: GenerationFailure | null;
  resume: (jobId: string) => void;
  reset: () => void;
}

interface UseGenerationContinuityResult {
  portraitUrl: string | null;
  jobId: string | null;
  localCartoon: LocalCartoon | null;
  restoring: boolean;
  reset: () => void;
}

function isTerminalFailure(stage: string | null, status: number | null): boolean {
  if (stage === null) return true;
  if (stage === 'job' || stage === 'enqueue') return true;
  return status !== null && status >= 400 && status < 500;
}

export function useGenerationContinuity({
  status,
  jobId,
  portraitUrl,
  error,
  resume,
  reset,
}: UseGenerationContinuityArgs): UseGenerationContinuityResult {
  const [localCartoon, setLocalCartoon] = useState<{
    record: LocalCartoon;
    restored: boolean;
  } | null>(null);
  const [restoring, setRestoring] = useState(true);
  const restoredRef = useRef(false);
  const savedJobRef = useRef<string | null>(null);
  const savingJobRef = useRef<string | null>(null);
  const handledFailureRef = useRef<string | null>(null);
  const resumedJobRef = useRef<string | null>(null);
  const liveJobIdRef = useRef<string | null>(jobId);

  useEffect(() => {
    liveJobIdRef.current = jobId;
  }, [jobId]);

  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    let cancelled = false;

    void (async () => {
      try {
        const pending = await getPendingGeneration();
        if (!pending || cancelled) return;

        const stored = await getCartoon(pending.jobId);
        if (cancelled) return;
        if (stored) {
          savedJobRef.current = stored.jobId;
          setLocalCartoon({ record: stored, restored: true });
          await clearPendingGeneration();
          return;
        }

        if (liveJobIdRef.current) return;

        resumedJobRef.current = pending.jobId;
        resume(pending.jobId);
      } finally {
        if (!cancelled) setRestoring(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resume]);

  useEffect(() => {
    if (!jobId) return;
    if (status !== 'queued' && status !== 'processing') return;
    void markGenerationPending(jobId);
  }, [jobId, status]);

  useEffect(() => {
    if (status !== 'done' || !jobId || !portraitUrl) return;
    if (savedJobRef.current === jobId || savingJobRef.current === jobId) return;
    savingJobRef.current = jobId;
    let cancelled = false;

    void (async () => {
      const record = await saveCartoon(jobId, portraitUrl);
      savingJobRef.current = null;
      if (!record) return;
      savedJobRef.current = jobId;
      await clearPendingGeneration();
      if (cancelled) return;
      setLocalCartoon({ record, restored: false });
    })();

    return () => {
      cancelled = true;
    };
  }, [jobId, portraitUrl, status]);

  const failureStage = error?.stage ?? null;
  const failureStatus = error?.status ?? null;
  useEffect(() => {
    if (status !== 'failed') return;
    const key = `${jobId ?? 'sem-job'}:${failureStage}:${failureStatus}`;
    if (handledFailureRef.current === key) return;
    handledFailureRef.current = key;

    if (isTerminalFailure(failureStage, failureStatus)) void clearPendingGeneration();

    if (resumedJobRef.current && resumedJobRef.current === jobId) {
      resumedJobRef.current = null;
      reset();
    }
  }, [failureStage, failureStatus, jobId, reset, status]);

  const resetWithLocal = useCallback(() => {
    resumedJobRef.current = null;
    setLocalCartoon(null);
    reset();
  }, [reset]);

  const current =
    localCartoon && (localCartoon.record.jobId === jobId || (jobId === null && localCartoon.restored))
      ? localCartoon.record
      : null;

  return {
    portraitUrl: portraitUrl ?? current?.uri ?? null,
    jobId: jobId ?? current?.jobId ?? null,
    localCartoon: current,
    restoring,
    reset: resetWithLocal,
  };
}

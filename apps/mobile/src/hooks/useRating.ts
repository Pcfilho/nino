import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { PetExpression } from '@nino/shared';

import { getAnonSessionId } from '@/lib/anonSession';
import {
  AppCheckAttestationError,
  getAppCheckToken,
  isAppCheckAttestationError,
} from '@/lib/appCheck';
import {
  RatingRequestError,
  classifyRatingDegradedState,
  ratingFailureStatus,
} from '@/lib/generationErrors';
import { useAuth } from '@/auth/AuthProvider';

const ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? 'http://localhost:8080';

export interface SubmitRatingBody {
  expression: PetExpression;
  verdict: 'legal' | 'ruim';
  tags: string[];
  note?: string;
}

async function postRating(
  jobId: string,
  body: SubmitRatingBody,
  getToken: () => Promise<string | null>,
): Promise<void> {
  const [anonSessionId, token, appCheckToken] = await Promise.all([
    getAnonSessionId(),
    getToken(),
    getAppCheckToken(),
  ]);
  const res = await fetch(`${ORIGIN}/generation/${jobId}/rating`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': appCheckToken,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ ...body, anonSessionId }),
  });
  if (res.status === 401) throw new AppCheckAttestationError();
  if (!res.ok) throw new RatingRequestError(res.status, `rating falhou (${res.status})`);
}

export function useRating() {
  const { getToken } = useAuth();
  const mutation = useMutation({
    mutationFn: ({ jobId, body }: { jobId: string; body: SubmitRatingBody }) =>
      postRating(jobId, body, getToken),
  });

  const submit = useCallback(
    async (jobId: string, body: SubmitRatingBody) => {
      try {
        await mutation.mutateAsync({ jobId, body });
      } catch {
      }
    },
    [mutation],
  );

  const errorKey = mutation.error
    ? isAppCheckAttestationError(mutation.error)
      ? 'capture.appCheckError'
      : classifyRatingDegradedState(ratingFailureStatus(mutation.error)).bodyKey
    : null;

  const errorDetail = mutation.error instanceof Error ? mutation.error.message : null;

  return { submit, submitted: mutation.isSuccess, errorKey, errorDetail };
}

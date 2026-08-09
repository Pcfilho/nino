import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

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

async function postSetRating(
  jobId: string,
  samePet: boolean,
  getToken: () => Promise<string | null>,
): Promise<void> {
  const [anonSessionId, token, appCheckToken] = await Promise.all([
    getAnonSessionId(),
    getToken(),
    getAppCheckToken(),
  ]);
  const res = await fetch(`${ORIGIN}/generation/${jobId}/set-rating`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Firebase-AppCheck': appCheckToken,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ anonSessionId, samePet }),
  });
  if (res.status === 401) throw new AppCheckAttestationError();
  if (!res.ok) throw new RatingRequestError(res.status, `set-rating falhou (${res.status})`);
}

export function useSetRating() {
  const { getToken } = useAuth();
  const mutation = useMutation({
    mutationFn: ({ jobId, samePet }: { jobId: string; samePet: boolean }) =>
      postSetRating(jobId, samePet, getToken),
  });

  const submit = useCallback(
    async (jobId: string, samePet: boolean) => {
      try {
        await mutation.mutateAsync({ jobId, samePet });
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

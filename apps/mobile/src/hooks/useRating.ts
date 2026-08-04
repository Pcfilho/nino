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

// Client do rating do teste do hook (#113) — fala com o backend Nest (apps/api).
// Mesmo padrão de ORIGIN do useGeneration.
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
  // @Public hoje: 401 vem exclusivamente do AppCheckGuard (rever se Clerk entrar nesta rota).
  if (res.status === 401) throw new AppCheckAttestationError();
  // O status vai em CAMPO, nunca interpolado na mensagem: esta rota é 429-ável
  // (`@Throttle({ generation: … })` no controller) e a mensagem crua não pode virar texto de tela.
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
        // Falha silenciosa: erro fica exposto via `error`, sem rejeitar a promise (capture.tsx
        // chama `submit` com `void`, sem `.catch`).
      }
    },
    [mutation],
  );

  // Chave de i18n, nunca texto pronto: quem renderiza chama `t()`. Mesmo contrato do
  // `GenerationFailure` (`bodyKey` pra tela, `message` cru só pra telemetria).
  const errorKey = mutation.error
    ? isAppCheckAttestationError(mutation.error)
      ? 'capture.appCheckError'
      : classifyRatingDegradedState(ratingFailureStatus(mutation.error)).bodyKey
    : null;

  /** Mensagem crua (com status) pra Sentry/`track()`. Nunca vai pra JSX. */
  const errorDetail = mutation.error instanceof Error ? mutation.error.message : null;

  return { submit, submitted: mutation.isSuccess, errorKey, errorDetail };
}

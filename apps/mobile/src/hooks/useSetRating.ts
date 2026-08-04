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

// Client do rating nível-set do #114 ("Todos parecem o mesmo pet?") — endpoint separado do
// rating por imagem (#113) pra não contaminar PetExpression com um pseudo-valor 'set'.
// Contrato acordado com o Bidu (pipeline/apps-api em PR separado).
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
  // @Public hoje: 401 vem exclusivamente do AppCheckGuard (rever se Clerk entrar nesta rota).
  if (res.status === 401) throw new AppCheckAttestationError();
  // O status vai em CAMPO, nunca interpolado na mensagem: esta rota é 429-ável
  // (`@Throttle({ generation: … })` no controller) e a mensagem crua não pode virar texto de tela.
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
        // Falha silenciosa: erro fica exposto via `error`, sem rejeitar a promise.
      }
    },
    [mutation],
  );

  // Chave de i18n, nunca texto pronto: quem renderiza chama `t()`.
  const errorKey = mutation.error
    ? isAppCheckAttestationError(mutation.error)
      ? 'capture.appCheckError'
      : classifyRatingDegradedState(ratingFailureStatus(mutation.error)).bodyKey
    : null;

  /** Mensagem crua (com status) pra Sentry/`track()`. Nunca vai pra JSX. */
  const errorDetail = mutation.error instanceof Error ? mutation.error.message : null;

  return { submit, submitted: mutation.isSuccess, errorKey, errorDetail };
}

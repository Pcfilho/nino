import * as Sentry from '@sentry/react-native';
import { useEffect } from 'react';

import type { useGeneration } from '@/hooks/useGeneration';
import { trackWithSession } from '@/lib/analytics';
import { classifyGenerationDegradedState } from '@/lib/generationErrors';

type GenerationError = ReturnType<typeof useGeneration>['error'];

/**
 * generation_failed (#293): depende dos campos PRIMITIVOS do erro (não da identidade do
 * objeto, reconstruído a cada render em useGeneration) — dispara de novo em cada falha
 * distinta, inclusive duas seguidas do mesmo tipo, porque generate() zera jobId/mutation
 * entre tentativas e o `error` passa por `null` no meio (gap natural do ciclo de vida, não
 * um guard manual). message crua vai pro Sentry como contexto — nunca pra UI.
 */
export function useGenerationFailureReport(error: GenerationError) {
  useEffect(() => {
    if (!error) return;
    const degradedState = classifyGenerationDegradedState(error);
    trackWithSession('generation_failed', {
      stage: error.stage,
      status: error.status,
      request_id: error.requestId,
      // #344: qual muro o usuário bateu. `retry_after_seconds` é telemetria e SÓ telemetria —
      // nenhuma copy imprime esse número (spec-06 §10.4).
      degraded_kind: degradedState.kind,
      quota_bucket: error.tooManyRequests?.kind === 'quota' ? error.tooManyRequests.body.bucket : null,
      retry_after_seconds: error.retryAfterSeconds,
      job_error_code: error.jobErrorCode,
    });
    Sentry.captureMessage('generation_failed', {
      level: 'error',
      tags: { stage: error.stage, degraded_kind: degradedState.kind },
      extra: {
        status: error.status,
        requestId: error.requestId,
        message: error.message,
        retryAfterSeconds: error.retryAfterSeconds,
        jobErrorCode: error.jobErrorCode,
        jobStage: error.jobStage,
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `error` fica de fora de propósito, ver comentário acima
  }, [error?.stage, error?.status, error?.requestId, error?.message]);
}

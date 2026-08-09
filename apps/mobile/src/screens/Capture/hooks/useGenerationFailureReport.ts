import * as Sentry from '@sentry/react-native';
import { useEffect } from 'react';

import type { useGeneration } from '@/hooks/useGeneration';
import { trackWithSession } from '@/lib/analytics';
import { classifyGenerationDegradedState } from '@/lib/generationErrors';

type GenerationError = ReturnType<typeof useGeneration>['error'];

export function useGenerationFailureReport(error: GenerationError) {
  useEffect(() => {
    if (!error) return;
    const degradedState = classifyGenerationDegradedState(error);
    trackWithSession('generation_failed', {
      stage: error.stage,
      status: error.status,
      request_id: error.requestId,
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

import {
  isGenerationGuardErrorCode,
  type GenerationJobErrorCode,
  type GenerationJobStage,
  type GenerationQuotaError,
  type GenerationTooManyRequests,
  type NinoPose,
} from '@nino/shared';

import {
  guardRetryCopyKeys,
  guardRetryReason,
  guidedRetryBodyKey,
  type GuidedRetryReason,
} from './guidedRetry';

export const GENERATION_FAILURE_STAGES = ['enqueue', 'poll', 'job'] as const;
export type GenerationFailureStage = (typeof GENERATION_FAILURE_STAGES)[number];

export const GENERATION_ERROR_PRESENTATIONS = ['banner', 'system', 'mascot'] as const;
export type GenerationErrorPresentation = (typeof GENERATION_ERROR_PRESENTATIONS)[number];

export interface GenerationFailure {
  stage: GenerationFailureStage;
  status: number | null;
  requestId: string | null;
  message: string;
  tooManyRequests: GenerationTooManyRequests | null;
  retryAfterSeconds: number | null;
  jobErrorCode: GenerationJobErrorCode | null;
  jobStage: GenerationJobStage | null;
}

export const GENERATION_DEGRADED_KINDS = [
  'unauthorized',
  'quota-acquisition',
  'quota-regeneration',
  'quota-session',
  'rate-limit',
  'too-many-requests',
  'invalid-photo',
  'job-photo',
  'job-pipeline',
  'server',
  'network',
] as const;
export type GenerationDegradedKind = (typeof GENERATION_DEGRADED_KINDS)[number];

export interface GenerationDegradedState {
  kind: GenerationDegradedKind;
  presentation: GenerationErrorPresentation;
  titleKey: string | null;
  bodyKey: string;
  expression: NinoPose;
  primaryAction: 'retry' | 'choose-photo' | 'back';
  showRetake: boolean;
  guidedRetryReason: GuidedRetryReason | null;
}

const DEGRADED_STATES: Record<GenerationDegradedKind, GenerationDegradedState> = {
  unauthorized: {
    kind: 'unauthorized',
    presentation: 'system',
    titleKey: 'generation.error.unauthorizedTitle',
    bodyKey: 'generation.error.unauthorized',
    expression: 'resting',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'quota-acquisition': {
    kind: 'quota-acquisition',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaAcquisitionTitle',
    bodyKey: 'generation.error.quotaAcquisition',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'quota-regeneration': {
    kind: 'quota-regeneration',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaRegenerationTitle',
    bodyKey: 'generation.error.quotaRegeneration',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'quota-session': {
    kind: 'quota-session',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaSessionTitle',
    bodyKey: 'generation.error.quotaSession',
    expression: 'resting',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'rate-limit': {
    kind: 'rate-limit',
    presentation: 'mascot',
    titleKey: 'generation.error.rateLimitedTitle',
    bodyKey: 'generation.error.rateLimited',
    expression: 'pensando',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: false,
  },
  'too-many-requests': {
    kind: 'too-many-requests',
    presentation: 'mascot',
    titleKey: 'generation.error.tooManyRequestsTitle',
    bodyKey: 'generation.error.tooManyRequests',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'invalid-photo': {
    kind: 'invalid-photo',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.invalidPhoto',
    expression: 'duvida',
    primaryAction: 'choose-photo',
    guidedRetryReason: null,
    showRetake: false,
  },
  'job-photo': {
    kind: 'job-photo',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.jobPhoto',
    expression: 'duvida',
    primaryAction: 'choose-photo',
    guidedRetryReason: null,
    showRetake: false,
  },
  'job-pipeline': {
    kind: 'job-pipeline',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.job',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: true,
  },
  server: {
    kind: 'server',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.server',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: true,
  },
  network: {
    kind: 'network',
    presentation: 'banner',
    titleKey: null,
    bodyKey: 'generation.error.network',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: false,
  },
};

const QUOTA_KIND_BY_BUCKET: Record<GenerationQuotaError['bucket'], GenerationDegradedKind> = {
  acquisition: 'quota-acquisition',
  regeneration: 'quota-regeneration',
  session: 'quota-session',
};

export function classifyGenerationDegradedState(
  failure: GenerationFailure,
): GenerationDegradedState {
  if (failure.status === 429) {
    const verdict = failure.tooManyRequests;
    if (verdict?.kind === 'quota') return DEGRADED_STATES[QUOTA_KIND_BY_BUCKET[verdict.body.bucket]];
    if (verdict?.kind === 'rate-limit') return DEGRADED_STATES['rate-limit'];
    return DEGRADED_STATES['too-many-requests'];
  }

  if (failure.stage === 'job') {
    if (!isGenerationGuardErrorCode(failure.jobErrorCode)) return DEGRADED_STATES['job-pipeline'];
    const reason = guardRetryReason(failure.jobErrorCode);
    if (!reason) return DEGRADED_STATES['job-photo'];
    return {
      ...DEGRADED_STATES['job-photo'],
      bodyKey: guidedRetryBodyKey(reason),
      guidedRetryReason: reason,
    };
  }

  if (failure.status === 401 || failure.status === 403) return DEGRADED_STATES.unauthorized;
  if (failure.status === 400) return DEGRADED_STATES['invalid-photo'];
  if (failure.status === null) return DEGRADED_STATES.network;
  return DEGRADED_STATES.server;
}

export function generationDegradedCopyKeys(): string[] {
  const stateKeys = GENERATION_DEGRADED_KINDS.flatMap((kind) => {
    const state = DEGRADED_STATES[kind];
    return state.titleKey ? [state.titleKey, state.bodyKey] : [state.bodyKey];
  });
  return [...stateKeys, ...guardRetryCopyKeys()];
}

export function classifyGenerationErrorPresentation(
  failure: GenerationFailure
): GenerationErrorPresentation {
  return classifyGenerationDegradedState(failure).presentation;
}

export function classifyGenerationError(failure: GenerationFailure): string {
  return classifyGenerationDegradedState(failure).bodyKey;
}


export class RatingRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'RatingRequestError';
    this.status = status;
  }
}

export interface RatingDegradedState {
  kind: GenerationDegradedKind;
  bodyKey: string;
}

const RATING_BODY_KEY_BY_KIND: Record<GenerationDegradedKind, string> = {
  unauthorized: 'generation.error.unauthorized',
  'quota-acquisition': 'rating.error.tooFast',
  'quota-regeneration': 'rating.error.tooFast',
  'quota-session': 'rating.error.tooFast',
  'rate-limit': 'rating.error.tooFast',
  'too-many-requests': 'rating.error.tooFast',
  'invalid-photo': 'rating.error.generic',
  'job-photo': 'rating.error.generic',
  'job-pipeline': 'rating.error.generic',
  server: 'generation.error.server',
  network: 'generation.error.network',
};

export function classifyRatingDegradedState(status: number | null): RatingDegradedState {
  const { kind } = classifyGenerationDegradedState({
    stage: 'enqueue',
    status,
    requestId: null,
    message: '',
    tooManyRequests: null,
    retryAfterSeconds: null,
    jobErrorCode: null,
    jobStage: null,
  });
  return { kind, bodyKey: RATING_BODY_KEY_BY_KIND[kind] };
}

export function ratingFailureStatus(error: unknown): number | null {
  return error instanceof RatingRequestError ? error.status : null;
}

export function ratingDegradedCopyKeys(): string[] {
  return [...new Set([...Object.values(RATING_BODY_KEY_BY_KIND), 'capture.appCheckError'])];
}

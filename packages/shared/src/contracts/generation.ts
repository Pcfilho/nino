import { z } from 'zod';
import { petSchema } from './pet';

export const GENERATION_STYLES = ['pixar', 'anime', 'aquarela', 'super-heroi'] as const;
export const generationStyleSchema = z.enum(GENERATION_STYLES);
export type GenerationStyle = z.infer<typeof generationStyleSchema>;

export const GENERATION_STATUSES = ['queued', 'processing', 'done', 'failed'] as const;
export const generationStatusSchema = z.enum(GENERATION_STATUSES);
export type GenerationStatus = z.infer<typeof generationStatusSchema>;

export const GENERATION_JOB_STAGES = ['reading', 'generating', 'cutting'] as const;
export const generationJobStageSchema = z.enum(GENERATION_JOB_STAGES);
export type GenerationJobStage = z.infer<typeof generationJobStageSchema>;

export const GENERATION_MODES = ['single', 'set'] as const;
export const generationModeSchema = z.enum(GENERATION_MODES);
export type GenerationMode = z.infer<typeof generationModeSchema>;

export const GENERATION_QUOTA_ERROR_CODES = [
  'generation_acquisition_quota_exhausted',
  'generation_regeneration_quota_exhausted',
  'generation_session_quota_exhausted',
] as const;
export const generationQuotaErrorCodeSchema = z.enum(GENERATION_QUOTA_ERROR_CODES);
export type GenerationQuotaErrorCode = z.infer<typeof generationQuotaErrorCodeSchema>;
const generationQuotaErrorBaseSchema = z.object({
  statusCode: z.literal(429),
  error: z.literal('Too Many Requests'),
  limit: z.number().int().positive(),
  requestId: z.string().min(1).optional(),
});
export const generationQuotaErrorSchema = z.discriminatedUnion('code', [
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_acquisition_quota_exhausted'),
    bucket: z.literal('acquisition'),
  }),
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_regeneration_quota_exhausted'),
    bucket: z.literal('regeneration'),
  }),
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_session_quota_exhausted'),
    bucket: z.literal('session'),
  }),
]);
export type GenerationQuotaError = z.infer<typeof generationQuotaErrorSchema>;

export const GENERATION_RETRY_AFTER_HEADER = 'Retry-After-generation';
export const GENERATION_RATE_LIMIT_MESSAGE = 'ThrottlerException: Too Many Requests';
export const generationRateLimitErrorSchema = z.object({
  statusCode: z.literal(429),
  message: z.string().min(1),
  requestId: z.string().min(1).optional(),
});
export type GenerationRateLimitError = z.infer<typeof generationRateLimitErrorSchema>;

export type GenerationTooManyRequests =
  | { kind: 'quota'; body: GenerationQuotaError }
  | { kind: 'rate-limit'; body: GenerationRateLimitError };

export function classifyGenerationTooManyRequests(body: unknown): GenerationTooManyRequests | null {
  const quota = generationQuotaErrorSchema.safeParse(body);
  if (quota.success) return { kind: 'quota', body: quota.data };
  const rateLimit = generationRateLimitErrorSchema.safeParse(body);
  if (rateLimit.success) return { kind: 'rate-limit', body: rateLimit.data };
  return null;
}

export const GENERATION_FORCED_THROTTLE_BODIES = {
  burst: {
    statusCode: 429,
    message: GENERATION_RATE_LIMIT_MESSAGE,
  } satisfies GenerationRateLimitError,
  session: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_session_quota_exhausted',
    bucket: 'session',
    limit: 3,
  } satisfies GenerationQuotaError,
  acquisition: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_acquisition_quota_exhausted',
    bucket: 'acquisition',
    limit: 25,
  } satisfies GenerationQuotaError,
  regeneration: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_regeneration_quota_exhausted',
    bucket: 'regeneration',
    limit: 10,
  } satisfies GenerationQuotaError,
} as const;
export type GenerationForceThrottleKind = keyof typeof GENERATION_FORCED_THROTTLE_BODIES;
export const GENERATION_FORCE_THROTTLE_KINDS = Object.keys(
  GENERATION_FORCED_THROTTLE_BODIES,
) as GenerationForceThrottleKind[];

export const PET_EXPRESSIONS = ['heroi', 'feliz', 'soninho', 'celebracao', 'atento'] as const;
export const petExpressionSchema = z.enum(PET_EXPRESSIONS);
export type PetExpression = z.infer<typeof petExpressionSchema>;
export const MINI_SET_EXPRESSIONS = ['soninho', 'feliz', 'celebracao'] as const satisfies readonly PetExpression[];

export const FULL_SET_EXPRESSIONS = ['feliz', 'soninho', 'celebracao', 'atento'] as const satisfies readonly PetExpression[];

export const setPortraitSchema = z.object({
  expression: petExpressionSchema,
  url: z.string().min(1),
});
export type SetPortrait = z.infer<typeof setPortraitSchema>;

export const generationPetIdentitySchema = petSchema.pick({
  species: true,
  breedGuess: true,
  baseColor: true,
  coatLength: true,
  earType: true,
  faceShape: true,
  confidence: true,
}).extend({
  species: z.enum(['dog', 'cat']),
});
export type GenerationPetIdentity = z.infer<typeof generationPetIdentitySchema>;

export const consentSchema = z.object({
  acceptedAt: z.iso.datetime(),
  policyVersion: z.string().min(1),
});
export type Consent = z.infer<typeof consentSchema>;

export const enqueueGenerationSchema = z.object({
  photo: z.string().min(1),
  style: generationStyleSchema.default('pixar'),
  petId: z.uuid().optional(),
  anonSessionId: z.string().min(1).optional(),
  consent: consentSchema,
  mode: generationModeSchema.default('single'),
});
export type EnqueueGeneration = z.infer<typeof enqueueGenerationSchema>;

export const GENERATION_FUNNEL_EVENTS = [
  'photo_uploaded',
  'generation_started',
  'generation_completed',
  'generation_failed',
  'set_viewed',
  'rating_submitted',
  'shared',
] as const;
export const generationFunnelEventSchema = z.enum(GENERATION_FUNNEL_EVENTS);

export const signupMiniSetRequestSchema = z.object({
  anonSessionId: z.string().min(1).max(64).nullish(),
});
export type SignupMiniSetRequest = z.infer<typeof signupMiniSetRequestSchema>;

export const SIGNUP_MINI_SET_SKIP_REASONS = [
  'no_eligible_pet',
  'no_consented_source',
  'daily_quota',
  'already_delivered',
] as const;
export const signupMiniSetSkipReasonSchema = z.enum(SIGNUP_MINI_SET_SKIP_REASONS);
export type SignupMiniSetSkipReason = z.infer<typeof signupMiniSetSkipReasonSchema>;

export const signupMiniSetResponseSchema = z.object({
  enqueued: z.number().int().nonnegative(),
  alreadyEvaluated: z.boolean(),
  reclaimed: z.number().int().nonnegative(),
  reason: signupMiniSetSkipReasonSchema.optional(),
});
export type SignupMiniSetResponse = z.infer<typeof signupMiniSetResponseSchema>;

export const generationClientEventSchema = z.object({
  anonSessionId: z.string().min(1).optional(),
  event: z.enum(['set_viewed', 'shared']),
});
export type GenerationClientEvent = z.infer<typeof generationClientEventSchema>;

export const GENERATION_GUARD_ERROR_CODES = [
  'guard_no_pet',
  'guard_human_subject',
  'guard_multiple_pets',
  'guard_pet_not_identifiable',
] as const;
export const generationGuardErrorCodeSchema = z.enum(GENERATION_GUARD_ERROR_CODES);
export type GenerationGuardErrorCode = z.infer<typeof generationGuardErrorCodeSchema>;

export const GENERATION_JOB_ERROR_CODES = [
  ...GENERATION_GUARD_ERROR_CODES,
  'qc_invalid_schema',
  'qc_empty_image',
  'qc_invalid_dimensions',
  'qc_missing_alpha',
  'qc_retry_budget_exhausted',
  'generation_failed',
  'generation_stalled',
] as const;

export function isGenerationGuardErrorCode(
  code: string | null | undefined,
): code is GenerationGuardErrorCode {
  return generationGuardErrorCodeSchema.safeParse(code).success;
}
export const generationJobErrorCodeSchema = z.enum(GENERATION_JOB_ERROR_CODES);
export type GenerationJobErrorCode = z.infer<typeof generationJobErrorCodeSchema>;

export function asGenerationJobErrorCode(
  error: string | null | undefined,
): GenerationJobErrorCode | null {
  const parsed = generationJobErrorCodeSchema.safeParse(error);
  return parsed.success ? parsed.data : null;
}

export const generationJobSchema = z.object({
  id: z.uuid(),
  status: generationStatusSchema,
  portraitUrl: z.string().nullable(),
  portraits: z.array(setPortraitSchema).nullable().default(null),
  error: z.string().nullable(),
  identity: generationPetIdentitySchema.nullable().default(null),
  requestId: z.string().min(1).optional(),
  stage: generationJobStageSchema.optional(),
});
export type GenerationJobView = z.infer<typeof generationJobSchema>;

export const RATING_TAGS = ['cor-errada', 'focinho-diferente', 'raca-errada', 'uncanny', 'feio'] as const;
export const ratingTagSchema = z.enum(RATING_TAGS);
export const ratingVerdictSchema = z.enum(['legal', 'ruim']);

export const submitRatingSchema = z.object({
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema).default([]),
  note: z.string().max(500).optional(),
  anonSessionId: z.string().min(1).optional(),
});
export type SubmitRating = z.infer<typeof submitRatingSchema>;

export const ratingViewSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema),
});
export type RatingView = z.infer<typeof ratingViewSchema>;

export const setRatingSchema = z.object({
  anonSessionId: z.string().min(1).optional(),
  samePet: z.boolean(),
});
export type SetRating = z.infer<typeof setRatingSchema>;

export const setRatingViewSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  samePet: z.boolean(),
});
export type SetRatingView = z.infer<typeof setRatingViewSchema>;

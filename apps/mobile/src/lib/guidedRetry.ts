import { RATING_TAGS, isGenerationGuardErrorCode, type GenerationGuardErrorCode } from '@nino/shared';

type RatingTag = (typeof RATING_TAGS)[number];


export const GUIDED_RETRY_REASONS = [
  'no-pet',
  'human-subject',
  'multiple-pets',
  'not-identifiable',
  'likeness-snout',
  'likeness-light',
  'likeness-body',
  'likeness-face',
  'likeness-default',
] as const;
export type GuidedRetryReason = (typeof GUIDED_RETRY_REASONS)[number];

const GUIDED_RETRY_BODY_KEYS: Record<GuidedRetryReason, string> = {
  'no-pet': 'generation.error.guard.noPet',
  'human-subject': 'generation.error.guard.humanSubject',
  'multiple-pets': 'generation.error.guard.multiplePets',
  'not-identifiable': 'generation.error.guard.notIdentifiable',
  'likeness-snout': 'reveal.guidedRetry.hint.snout',
  'likeness-light': 'reveal.guidedRetry.hint.light',
  'likeness-body': 'reveal.guidedRetry.hint.body',
  'likeness-face': 'reveal.guidedRetry.hint.face',
  'likeness-default': 'reveal.guidedRetry.hint.default',
};

export function guidedRetryBodyKey(reason: GuidedRetryReason): string {
  return GUIDED_RETRY_BODY_KEYS[reason];
}

const GUARD_REASON_BY_CODE: Record<GenerationGuardErrorCode, GuidedRetryReason> = {
  guard_no_pet: 'no-pet',
  guard_human_subject: 'human-subject',
  guard_multiple_pets: 'multiple-pets',
  guard_pet_not_identifiable: 'not-identifiable',
};

export function guardRetryReason(code: string | null | undefined): GuidedRetryReason | null {
  if (!isGenerationGuardErrorCode(code)) return null;
  return GUARD_REASON_BY_CODE[code] ?? null;
}

const HINT_BY_TAG: Record<RatingTag, GuidedRetryReason> = {
  'focinho-diferente': 'likeness-snout',
  'cor-errada': 'likeness-light',
  'raca-errada': 'likeness-body',
  uncanny: 'likeness-face',
  feio: 'likeness-face',
};

const HINT_TAG_PRIORITY: readonly RatingTag[] = [
  'focinho-diferente',
  'cor-errada',
  'raca-errada',
  'uncanny',
  'feio',
];

export function likenessRetryReason(tags: readonly string[]): GuidedRetryReason {
  for (const tag of HINT_TAG_PRIORITY) {
    if (tags.includes(tag)) return HINT_BY_TAG[tag];
  }
  return 'likeness-default';
}

export function guardRetryCopyKeys(): string[] {
  return Object.values(GUARD_REASON_BY_CODE).map(guidedRetryBodyKey);
}

export function guidedRetryCopyKeys(): string[] {
  return [
    ...GUIDED_RETRY_REASONS.map(guidedRetryBodyKey),
    'reveal.guidedRetry.ownership',
    'reveal.guidedRetry.accept',
    'reveal.guidedRetry.decline',
    'reveal.guidedRetry.declined',
  ];
}

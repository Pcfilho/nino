import type { GenerationQuotaErrorCode } from '@nino/shared';

export const GENERATION_BUDGET_BUCKETS = ['acquisition', 'regeneration', 'exempt'] as const;
export type GenerationBudgetBucket = (typeof GENERATION_BUDGET_BUCKETS)[number];

export interface GenerationBudgetLimits {
  global: number;
  acquisitionReserve: number;
  regeneration: number;
  proFull?: number;
}

export interface GenerationQuotaWindow {
  limits: GenerationBudgetLimits;
  since: Date;
}

export interface GenerationBudgetUsage {
  global: number;
  acquisition: number;
  regeneration: number;
}

export type CountedBudgetBucket = Exclude<GenerationBudgetBucket, 'exempt'>;

export interface GenerationBudgetExhaustion {
  bucket: GenerationBudgetBucket;
  code: GenerationQuotaErrorCode;
  limit: number;
}

export function classifyGenerationBucket(
  hasPreviousGeneration: boolean,
  isGuidedRetry = false,
): GenerationBudgetBucket {
  if (!hasPreviousGeneration) return 'acquisition';
  return isGuidedRetry ? 'exempt' : 'regeneration';
}

export function effectiveRegenerationLimit(limits: GenerationBudgetLimits): number {
  return Math.min(limits.regeneration, limits.global - limits.acquisitionReserve);
}

export function effectiveProFullLimit(limits: GenerationBudgetLimits): number {
  return Math.max(0, Math.min(limits.proFull ?? 0, limits.global - limits.acquisitionReserve - limits.regeneration));
}

export function isProFullBudgetExhausted(
  usage: { global: number; proFull: number },
  requestedUnits: number,
  limits: GenerationBudgetLimits,
): boolean {
  return (
    usage.global + requestedUnits > limits.global ||
    usage.proFull + requestedUnits > effectiveProFullLimit(limits)
  );
}

export function generationBudgetExhaustion(
  bucket: GenerationBudgetBucket,
  usage: GenerationBudgetUsage,
  requestedUnits: number,
  limits: GenerationBudgetLimits,
): GenerationBudgetExhaustion | null {
  if (bucket === 'exempt') {
    if (usage.global + requestedUnits > limits.global) {
      return { bucket, code: 'generation_acquisition_quota_exhausted', limit: limits.global };
    }
    return null;
  }
  const limit = bucket === 'acquisition' ? limits.global : effectiveRegenerationLimit(limits);
  if (usage.global + requestedUnits > limits.global || usage[bucket] + requestedUnits > limit) {
    return {
      bucket,
      code: bucket === 'acquisition'
        ? 'generation_acquisition_quota_exhausted'
        : 'generation_regeneration_quota_exhausted',
      limit,
    };
  }
  return null;
}

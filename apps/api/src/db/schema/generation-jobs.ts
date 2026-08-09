import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, jsonb, timestamp, index, integer, numeric } from 'drizzle-orm/pg-core';
import type { GenerationJobStage, GenerationMode, SetPortrait } from '@nino/shared';

export const generationJobs = pgTable(
  'generation_jobs',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id'),
    requestedBy: uuid('requested_by'),
    anonSessionId: text('anon_session_id'),
    appInstanceId: text('app_instance_id'),
    status: text('status').notNull().default('queued'),
    stage: text('stage').$type<GenerationJobStage>(),
    style: text('style').notNull(),
    mode: text('mode').$type<GenerationMode>().notNull().default('single'),
    generationUnits: integer('generation_units').notNull().default(1),
    budgetBucket: text('budget_bucket').$type<'acquisition' | 'regeneration' | 'exempt' | 'pro_full'>(),
    inputPhotoRef: text('input_photo_ref').notNull(),
    inputDiscardedAt: timestamp('input_discarded_at', { withTimezone: true }),
    result: jsonb('result').$type<{ portraitUrl: string; portraits?: SetPortrait[]; bustUrl?: string; schema?: unknown }>(),
    error: text('error'),
    failureRequestId: uuid('failure_request_id'),
    totalCostUsd: numeric('total_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
    consentAcceptedAt: timestamp('consent_accepted_at', { withTimezone: true }),
    consentPolicyVersion: text('consent_policy_version'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('generation_jobs_status_idx').on(t.status),
    index('generation_jobs_anon_session_idx').on(t.anonSessionId),
    index('generation_jobs_created_at_idx').on(t.createdAt),
    index('generation_jobs_budget_bucket_created_at_idx').on(t.budgetBucket, t.createdAt),
    index('generation_jobs_requested_by_created_at_idx').on(t.requestedBy, t.createdAt),
    index('generation_jobs_app_instance_created_at_idx').on(t.appInstanceId, t.createdAt),
    index('generation_jobs_pet_id_idx').on(t.petId),
    index('generation_jobs_input_pending_idx')
      .on(t.updatedAt)
      .where(sql`input_discarded_at is null`),
  ],
);

export type GenerationJobRow = typeof generationJobs.$inferSelect;
export type NewGenerationJob = typeof generationJobs.$inferInsert;

export const GENERATION_STAGES = ['vision', 'guard', 'image', 'cutout'] as const;
export type GenerationStage = (typeof GENERATION_STAGES)[number];

export const generationStageMetrics = pgTable(
  'generation_stage_metrics',
  {
    id: uuid('id').primaryKey(),
    jobId: uuid('job_id').notNull().references(() => generationJobs.id, { onDelete: 'cascade' }),
    stage: text('stage').$type<GenerationStage>().notNull(),
    modelId: text('model_id').notNull(),
    promptVersion: text('prompt_version').notNull(),
    costUsd: numeric('cost_usd', { precision: 12, scale: 6 }).notNull(),
    costKind: text('cost_kind').$type<'actual' | 'estimated'>().notNull(),
    pricingVersion: text('pricing_version').notNull(),
    attemptCount: integer('attempt_count').notNull().default(1),
    providerUsage: jsonb('provider_usage').$type<Record<string, number>>(),
    latencyMs: integer('latency_ms').notNull(),
    status: text('status').$type<'succeeded' | 'failed'>().notNull(),
    failureReason: text('failure_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('generation_stage_metrics_job_id_idx').on(t.jobId)],
);

export type GenerationStageMetric = typeof generationStageMetrics.$inferSelect;
export type NewGenerationStageMetric = typeof generationStageMetrics.$inferInsert;

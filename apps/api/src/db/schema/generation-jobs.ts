import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, jsonb, timestamp, index, integer, numeric } from 'drizzle-orm/pg-core';
import type { GenerationJobStage, GenerationMode, SetPortrait } from '@nino/shared';

// Job de geração (lift do POC → Postgres durável). pet_id/requested_by NULLABLE: o funil
// aha-first gera ANTES do signup/pet (anônimo via anon_session_id); reclamado depois (ADR 0003).
export const generationJobs = pgTable(
  'generation_jobs',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id'),
    requestedBy: uuid('requested_by'),
    anonSessionId: text('anon_session_id'),
    // Identidade VERIFICADA da instalação (App Check), usada como chave de cota (#126).
    // `anon_session_id` vem do corpo e é rotacionável; este não é escolhido pelo cliente. Continua
    // nullable: o funil roda com App Check desligado em dev, e jobs anteriores não têm.
    appInstanceId: text('app_instance_id'),
    status: text('status').notNull().default('queued'), // queued|processing|done|failed
    stage: text('stage').$type<GenerationJobStage>(),
    style: text('style').notNull(),
    mode: text('mode').$type<GenerationMode>().notNull().default('single'),
    generationUnits: integer('generation_units').notNull().default(1),
    // `exempt` = segunda tentativa guiada após rating negativo (#361). Fica fora do contador de
    // regeração; as somas por balde filtram por valor, então uma linha `exempt` simplesmente não
    // entra na de regeração. `pro_full` = set completo Pro (#111): balde PRÓPRIO, nunca
    // `regeneration` — um lote pago por evento de assinatura não pode competir pelo pool que
    // sustenta o mini-set de signup e a regeração do funil gratuito. Coluna `text` sem CHECK no
    // Postgres, então o novo valor não precisa de migration — só deste tipo.
    budgetBucket: text('budget_bucket').$type<'acquisition' | 'regeneration' | 'exempt' | 'pro_full'>(),
    inputPhotoRef: text('input_photo_ref').notNull(),
    // Quando a foto ORIGINAL do usuário foi agendada para exclusão (#392). A ref continua aqui
    // para diagnóstico, mas o objeto já não existe mais no bucket. Coluna própria em vez de
    // limpar `input_photo_ref` (que é notNull) porque a varredura precisa de um jeito idempotente
    // de saber que já cuidou deste job — sem ela, toda passada reagendaria a mesma foto.
    inputDiscardedAt: timestamp('input_discarded_at', { withTimezone: true }),
    result: jsonb('result').$type<{ portraitUrl: string; portraits?: SetPortrait[]; bustUrl?: string; schema?: unknown }>(),
    error: text('error'),
    failureRequestId: uuid('failure_request_id'),
    totalCostUsd: numeric('total_cost_usd', { precision: 12, scale: 6 }).notNull().default('0'),
    // Consentimento LGPD (#116) — nullable pq jobs anteriores a essa migration não têm; toda
    // linha nova sempre tem (enqueueGenerationSchema exige consent, ver GenerationService.enqueue).
    consentAcceptedAt: timestamp('consent_accepted_at', { withTimezone: true }),
    consentPolicyVersion: text('consent_policy_version'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('generation_jobs_status_idx').on(t.status), // claim do worker
    index('generation_jobs_anon_session_idx').on(t.anonSessionId), // reclamar pós-signup
    index('generation_jobs_created_at_idx').on(t.createdAt), // sum diário de unidades
    index('generation_jobs_budget_bucket_created_at_idx').on(t.budgetBucket, t.createdAt),
    index('generation_jobs_requested_by_created_at_idx').on(t.requestedBy, t.createdAt), // quota do tutor
    index('generation_jobs_app_instance_created_at_idx').on(t.appInstanceId, t.createdAt), // quota por instalação
    index('generation_jobs_pet_id_idx').on(t.petId), // dedup do mini-set por pet
    // Varredura de retenção (#392): parcial porque só interessa o que AINDA não foi descartado, e
    // essa fatia encolhe com o tempo enquanto a tabela cresce.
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

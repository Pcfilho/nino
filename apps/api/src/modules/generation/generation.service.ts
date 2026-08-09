import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  FULL_SET_EXPRESSIONS,
  genId,
  MINI_SET_EXPRESSIONS,
  type EnqueueGeneration,
  type GenerationClientEvent,
  type SignupMiniSetSkipReason,
} from '@nino/shared';

import { DEFAULT_GENERATION_STALL_TIMEOUT_MS } from '../../config/env';
import type { GenerationJobRow } from '../../db/schema/generation-jobs';
import { GenerationRepository, type FullExpressionSetSkipReason } from './generation.repository';
import { GENERATOR, type Generator } from './generator.port';
import { QUEUE, type QueuePort } from './queue.port';
import {
  dataUrlToBytes,
  isJobInputStorageRef,
  resolveDeliveryUrl,
  STORAGE,
  type StoragePort,
} from './storage.port';
import { GenerationAnalyticsService } from './generation-analytics.service';
import { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import { RecraftBalanceService } from '../provider-balance/recraft-balance.service';
import { sanitizeUploadedPhoto, UnreadablePhotoError } from '../../lib/photo-sanitize';
import { inspectGenerationResult, type GenerationQcFailureReason } from './generation-qc';
import { isPetNotDetectedError } from './pipeline/pet.schema';
import type { GenerationBudgetLimits, GenerationQuotaWindow } from './generation-budget';
import { GenerationCampaignService, type ResolvedQuotaWindow } from './generation-campaign.service';

class GenerationProcessingError extends Error {
  constructor(readonly code: GenerationQcFailureReason | 'qc_retry_budget_exhausted' | 'account_deleted') {
    super(code);
  }
}

@Injectable()
export class GenerationService {
  private readonly logger = new Logger(GenerationService.name);
  constructor(
    private readonly repo: GenerationRepository,
    private readonly config: ConfigService,
    @Inject(GENERATOR) private readonly generator: Generator,
    @Inject(QUEUE) private readonly queue: QueuePort,
    @Inject(STORAGE) private readonly storage: StoragePort,
    private readonly analytics: GenerationAnalyticsService,
    private readonly storageDeletions: StorageDeletionRepository,
    private readonly recraftBalance: RecraftBalanceService,
    private readonly campaigns: GenerationCampaignService,
  ) {}

  async enqueue(
    input: EnqueueGeneration,
    requestedBy?: string,
    appInstanceId?: string,
  ): Promise<GenerationJobRow> {
    if (!requestedBy && !input.anonSessionId) throw new BadRequestException('anonSessionId is required');
    const id = genId();
    let inputPhotoRef = input.photo;
    if (inputPhotoRef.startsWith('data:')) {
      const raw = dataUrlToBytes(inputPhotoRef);
      const safe = await this.sanitizePhoto(raw.bytes, raw.contentType);
      inputPhotoRef = await this.storage.put(`jobs/${id}/input`, safe.bytes, safe.contentType);
    } else if (!this.storage.owns(inputPhotoRef)) {
      throw new BadRequestException('photo inválida: use data-url ou URL do storage configurado');
    }
    await this.repo.createWithinDailyLimits(
      {
        id,
        status: 'queued',
        style: input.style,
        mode: input.mode,
        generationUnits: input.mode === 'set' ? 5 : 1,
        inputPhotoRef,
        petId: input.petId ?? null,
        requestedBy: requestedBy ?? null,
        anonSessionId: input.anonSessionId ?? null,
        appInstanceId: appInstanceId ?? null,
        consentAcceptedAt: new Date(input.consent.acceptedAt),
        consentPolicyVersion: input.consent.policyVersion,
      },
      this.config.get<number>('GENERATION_DAILY_SESSION_LIMIT', 3),
      await this.quotaWindow(),
    );
    this.queue.schedule(() => this.processNext());
    const job = await this.repo.get(id);
    if (!job) throw new Error('job desapareceu após create');
    this.analytics.track(
      { userId: requestedBy, anonSessionId: input.anonSessionId },
      'generation_started',
      {
        generation_job_id: id,
        pet_id: input.petId,
        generation_mode: input.mode,
        generation_style: input.style,
      },
    );
    return job;
  }

  private async sanitizePhoto(
    bytes: Buffer,
    contentType: string,
  ): Promise<{ bytes: Buffer; contentType: string }> {
    try {
      return await sanitizeUploadedPhoto(bytes, contentType);
    } catch (error) {
      if (error instanceof UnreadablePhotoError) {
        this.logger.warn({ err: error }, 'foto rejeitada na sanitização');
        throw new BadRequestException('photo inválida: não foi possível ler a imagem enviada');
      }
      throw error;
    }
  }

  async reclaimAnonymousSession(userId: string, anonSessionId: string): Promise<number> {
    const withinDays = this.config.get<number>('ANONYMOUS_GENERATION_RETENTION_DAYS', 30);
    const { claimed, matched } = await this.repo.reclaimAnonymousJobs(
      userId,
      anonSessionId,
      withinDays,
    );
    if (claimed > 0) {
      this.analytics.track({ userId }, 'anonymous_generation_reclaimed', { job_count: claimed });
    }
    if (matched > claimed) {
      this.logger.warn(
        { userId, matched, claimed, withinDays },
        'reclaim parcial da sessão anônima: jobs casaram a sessão mas não foram amarrados',
      );
    }
    return claimed;
  }

  async adoptAnonymousPortrait(userId: string): Promise<string | null> {
    const adopted = await this.repo.adoptAnonymousPortrait(userId);
    if (!adopted) return null;
    this.analytics.track({ userId }, 'anonymous_portrait_adopted', { pet_id: adopted.petId });
    return adopted.portraitRef;
  }

  hasPetEligibleForSignupMiniSet(userId: string): Promise<boolean> {
    return this.repo.hasPetEligibleForSignupMiniSet(userId);
  }

  async enqueueSignupMiniSets(
    userId: string,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: SignupMiniSetSkipReason | null }> {
    const { jobs, skipReason } = await this.repo.createSignupMiniSetsWithinDailyLimits(
      userId,
      this.config.get<number>('GENERATION_DAILY_SESSION_LIMIT', 3),
      await this.quotaWindow(),
    );
    for (const job of jobs) {
      this.analytics.track({ userId }, 'expression_set_enqueued', {
        tier: 'mini', pet_id: job.petId, generation_job_id: job.id, expression_count: 3,
      });
      this.queue.schedule(() => this.processNext());
    }
    return { jobs, skipReason };
  }

  async enqueueFullExpressionSets(
    userId: string,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: FullExpressionSetSkipReason | null }> {
    const { jobs, skipReason } = await this.repo.createFullExpressionSetsWithinDailyLimits(
      userId,
      await this.quotaWindow(),
    );
    for (const job of jobs) {
      this.analytics.track({ userId }, 'expression_set_enqueued', {
        tier: 'full', pet_id: job.petId, generation_job_id: job.id,
        expression_count: FULL_SET_EXPRESSIONS.length,
      });
      this.queue.schedule(() => this.processNext());
    }
    return { jobs, skipReason };
  }

  get(id: string): Promise<GenerationJobRow | null> {
    return this.repo.get(id);
  }

  async getView(id: string): Promise<GenerationJobRow | null> {
    const job = await this.healIfStalled(await this.repo.get(id));
    if (!job?.result) return job;
    const portraitUrl = await resolveDeliveryUrl(this.storage, job.result.portraitUrl);
    const portraits = job.result.portraits
      ? await Promise.all(job.result.portraits.map(async (portrait) => ({
          ...portrait,
          url: await resolveDeliveryUrl(this.storage, portrait.url),
        })))
      : undefined;
    return { ...job, result: { ...job.result, portraitUrl, portraits } };
  }

  private async healIfStalled(job: GenerationJobRow | null): Promise<GenerationJobRow | null> {
    if (!job || job.status !== 'processing') return job;
    const staleAfterMs = this.config.get<number>(
      'GENERATION_STALL_TIMEOUT_MS',
      DEFAULT_GENERATION_STALL_TIMEOUT_MS,
    );
    const staleForMs = Date.now() - job.updatedAt.getTime();
    if (staleForMs < staleAfterMs) return job;

    const failureRequestId = genId();
    this.logger.warn(
      { jobId: job.id, staleForMs, staleAfterMs, failureRequestId },
      'generation job travado marcado como failed (#506)',
    );
    const healed = await this.repo.markStalledAsFailed(job.id, failureRequestId);
    if (!healed) return job;
    this.analytics.track(
      { userId: healed.requestedBy, anonSessionId: healed.anonSessionId },
      'generation_failed',
      {
        generation_job_id: healed.id,
        pet_id: healed.petId,
        generation_mode: healed.mode,
        generation_style: healed.style,
        generation_units: healed.generationUnits,
        total_cost_usd: Number(healed.totalCostUsd ?? 0),
        latency_ms: elapsedMs(healed.createdAt),
        reason: 'generation_stalled',
      },
    );
    return healed;
  }

  async processNext(): Promise<GenerationJobRow | null> {
    const job = await this.repo.takeNextQueued();
    if (!job) return null;
    try {
      let result = await this.generate(job);
      const minimumDimension = this.config.get<number>('GENERATION_QC_MIN_DIMENSION', 256);
      const firstQc = await inspectGenerationResult(result, minimumDimension);
      if (!firstQc.ok) {
        const retryUnits = job.generationUnits;
        const reserved = await this.repo.reserveRetryUnits(
          job.id,
          retryUnits,
          await this.quotaWindow(),
        );
        if (!reserved) throw new GenerationProcessingError('qc_retry_budget_exhausted');

        await wait(this.config.get<number>('GENERATION_QC_RETRY_BACKOFF_MS', 1_000));
        result = await this.generate(job);
        const retryQc = await inspectGenerationResult(result, minimumDimension);
        if (!retryQc.ok) throw new GenerationProcessingError(retryQc.reason);
      }
      const finalization = await this.repo.withResultPersistenceLock(job, async () => {
        let portraitUrl = result.portraitUrl;
        if (!result.portraits && portraitUrl.startsWith('data:')) {
          const { bytes, contentType } = dataUrlToBytes(portraitUrl);
          portraitUrl = await this.storage.put(`jobs/${job.id}/heroi.png`, bytes, contentType);
        }
        const portraits = result.portraits
          ? await Promise.all(result.portraits.map(async (portrait) => {
              if (!portrait.url.startsWith('data:')) return portrait;
              const { bytes, contentType } = dataUrlToBytes(portrait.url);
              return {
                ...portrait,
                url: await this.storage.put(`jobs/${job.id}/${portrait.expression}.png`, bytes, contentType),
              };
            }))
          : undefined;
        const heroUrl = portraits?.find(({ expression }) => expression === 'heroi')?.url ?? portraitUrl;
        return this.repo.update(job.id, {
          status: 'done',
          stage: null,
          result: { ...result, portraitUrl: heroUrl, portraits },
        });
      });
      if (!finalization.allowed) throw new GenerationProcessingError('account_deleted');
      const done = finalization.value;
      await this.deleteCompletedInput(job);
      void this.recraftBalance.refreshIfStale().catch(() => undefined);
      this.analytics.track(
        { userId: job.requestedBy, anonSessionId: job.anonSessionId },
        'generation_completed',
        {
          generation_job_id: job.id,
          pet_id: job.petId,
          generation_mode: job.mode,
          generation_style: job.style,
          generation_units: job.generationUnits,
          total_cost_usd: Number(done?.totalCostUsd ?? job.totalCostUsd ?? 0),
          latency_ms: elapsedMs(job.createdAt),
        },
      );
      const tier = expressionSetTier(job);
      if (tier) {
        this.analytics.track(
          { userId: job.requestedBy, anonSessionId: job.anonSessionId },
          'expression_set_generated',
          { tier, pet_id: job.petId, generation_job_id: job.id, expression_count: job.generationUnits },
        );
      }
      return done;
    } catch (error) {
      const reason = isPetNotDetectedError(error) || error instanceof GenerationProcessingError
        ? error.code
        : 'generation_failed';
      const failureRequestId = genId();
      this.logger.error(
        { err: error, jobId: job.id, requestId: failureRequestId },
        'generation processing failed',
      );
      const failed = await this.repo.update(job.id, {
        status: 'failed',
        stage: null,
        error: reason,
        failureRequestId,
      });
      this.analytics.track(
        { userId: job.requestedBy, anonSessionId: job.anonSessionId },
        'generation_failed',
        {
          generation_job_id: job.id,
          pet_id: job.petId,
          generation_mode: job.mode,
          generation_style: job.style,
          generation_units: job.generationUnits,
          total_cost_usd: Number(failed?.totalCostUsd ?? job.totalCostUsd ?? 0),
          latency_ms: elapsedMs(job.createdAt),
          reason,
        },
      );
      return failed;
    }
  }

  private generate(job: GenerationJobRow) {
    return this.generator.generate(
        {
          photo: job.inputPhotoRef,
          style: job.style,
          mode: job.mode,
          ...(expressionSetTier(job) === 'mini' ? { expressions: MINI_SET_EXPRESSIONS } : {}),
          ...(expressionSetTier(job) === 'full' ? { expressions: FULL_SET_EXPRESSIONS } : {}),
        },
        async (metric) => {
          try {
            await this.repo.recordStage({
              id: genId(),
              jobId: job.id,
              ...metric,
              costUsd: metric.costUsd.toFixed(6),
              failureReason: metric.failureReason ?? null,
            });
          } catch {
            this.logger.error({ jobId: job.id, stage: metric.stage }, 'generation telemetry persistence failed');
          }
        },
        async (stage) => {
          try {
            await this.repo.update(job.id, { stage });
          } catch {
            this.logger.error(
              { jobId: job.id, stage },
              'generation progress persistence failed',
            );
          }
        },
      );
  }

  async trackClientEvent(id: string, input: GenerationClientEvent, userId?: string): Promise<boolean> {
    const ownsJob = userId
      ? await this.repo.belongsToUser(id, userId)
      : input.anonSessionId
        ? await this.repo.belongsToSession(id, input.anonSessionId)
        : false;
    if (!ownsJob) return false;
    this.analytics.track(
      { userId, anonSessionId: input.anonSessionId },
      input.event,
      { generation_job_id: id },
    );
    return true;
  }

  private async deleteCompletedInput(job: GenerationJobRow): Promise<void> {
    const ref = this.storage.canonicalRef(job.inputPhotoRef);
    if (!ref || !isJobInputStorageRef(ref, job.id)) return;
    try {
      await this.storage.delete(ref);
    } catch (error) {
      this.logger.error({ err: error, jobId: job.id }, 'generation input cleanup failed');
      await this.storageDeletions
        .schedule([job.inputPhotoRef], 'generation_input_consumed')
        .catch((scheduleError: unknown) => {
          this.logger.error(
            { err: scheduleError, jobId: job.id },
            'generation input cleanup could not be scheduled',
          );
        });
    }
  }

  async describeQuota(now = new Date()): Promise<{ base: GenerationBudgetLimits } & ResolvedQuotaWindow> {
    const base = this.budgetLimits();
    return { base, ...(await this.campaigns.describe(base, now)) };
  }

  private quotaWindow(): Promise<GenerationQuotaWindow> {
    return this.campaigns.resolve(this.budgetLimits());
  }

  private budgetLimits(): GenerationBudgetLimits {
    const paid = this.config.get<string>('GENERATION_MODE') === 'real';
    return {
      global: paid
        ? this.config.get<number>('GENERATION_DAILY_GLOBAL_LIMIT', 25)
        : Number.MAX_SAFE_INTEGER,
      acquisitionReserve: this.config.get<number>('GENERATION_DAILY_ACQUISITION_RESERVE', 15),
      regeneration: this.config.get<number>('GENERATION_DAILY_REGENERATION_LIMIT', 10),
      proFull: this.config.get<number>('GENERATION_DAILY_PRO_FULL_LIMIT', 20),
    };
  }
}

function expressionSetTier(job: Pick<GenerationJobRow, 'mode' | 'generationUnits'>): 'mini' | 'full' | null {
  if (job.mode !== 'set') return null;
  if (job.generationUnits === MINI_SET_EXPRESSIONS.length) return 'mini';
  if (job.generationUnits === FULL_SET_EXPRESSIONS.length) return 'full';
  return null;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function elapsedMs(createdAt: Date | undefined): number {
  return createdAt ? Math.max(0, Date.now() - createdAt.getTime()) : 0;
}

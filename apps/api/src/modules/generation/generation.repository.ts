import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, exists, gte, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { FULL_SET_EXPRESSIONS, genId, type SignupMiniSetSkipReason } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { generationJobs, generationStageMetrics, type GenerationJobRow, type NewGenerationJob, type NewGenerationStageMetric } from '../../db/schema/generation-jobs';
import { generationRatings, generationSetRatings } from '../../db/schema/generation-ratings';
import { petMembers, pets } from '../../db/schema/pets';
import { users } from '../../db/schema/users';
import { STORAGE, type StoragePort } from './storage.port';
import {
  classifyGenerationBucket,
  generationBudgetExhaustion,
  isProFullBudgetExhausted,
  type GenerationQuotaWindow,
} from './generation-budget';

export type FullExpressionSetSkipReason =
  | 'no_eligible_pet'
  | 'no_consented_source'
  | 'daily_quota'
  | 'already_delivered';

@Injectable()
export class GenerationRepository {
  private readonly logger = new Logger(GenerationRepository.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  private static readonly BILLABLE = sql`not (${generationJobs.status} = 'failed' and ${generationJobs.totalCostUsd} = 0)`;

  async create(row: NewGenerationJob): Promise<void> {
    await this.db.insert(generationJobs).values(row);
  }

  async reclaimAnonymousJobs(
    userId: string,
    anonSessionId: string,
    withinDays: number,
  ): Promise<{ claimed: number; matched: number }> {
    const notBefore = new Date(Date.now() - withinDays * 24 * 60 * 60 * 1000);
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const [total] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(generationJobs)
        .where(eq(generationJobs.anonSessionId, anonSessionId));
      const claimed = await tx
        .update(generationJobs)
        .set({ requestedBy: userId, updatedAt: new Date() })
        .where(
          and(
            eq(generationJobs.anonSessionId, anonSessionId),
            isNull(generationJobs.requestedBy),
            gte(generationJobs.createdAt, notBefore),
          ),
        )
        .returning({ id: generationJobs.id });
      return { claimed: claimed.length, matched: total?.count ?? 0 };
    });
  }

  async adoptAnonymousPortrait(
    userId: string,
  ): Promise<{ petId: string; portraitRef: string } | null> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);

      const [pet] = await tx
        .select({ id: pets.id })
        .from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(and(isNull(pets.deletedAt), isNull(pets.avatarUri)))
        .orderBy(desc(pets.createdAt))
        .limit(1);
      if (!pet) return null;

      const [job] = await tx
        .select({
          id: generationJobs.id,
          portraitUrl: sql<string | null>`${generationJobs.result}->>'portraitUrl'`,
        })
        .from(generationJobs)
        .where(
          and(
            eq(generationJobs.requestedBy, userId),
            isNull(generationJobs.petId),
            isNotNull(generationJobs.anonSessionId),
            eq(generationJobs.status, 'done'),
            eq(generationJobs.mode, 'single'),
            sql`${generationJobs.result}->>'portraitUrl' is not null`,
          ),
        )
        .orderBy(desc(generationJobs.createdAt))
        .limit(1);
      if (!job?.portraitUrl) return null;

      const portraitRef = this.storage.canonicalRef(job.portraitUrl) ?? job.portraitUrl;

      const [adopted] = await tx
        .update(pets)
        .set({ avatarUri: portraitRef, updatedAt: new Date() })
        .where(and(eq(pets.id, pet.id), isNull(pets.avatarUri)))
        .returning({ id: pets.id });
      if (!adopted) return null;

      await tx
        .update(generationJobs)
        .set({ petId: pet.id, updatedAt: new Date() })
        .where(and(eq(generationJobs.id, job.id), isNull(generationJobs.petId)));

      return { petId: adopted.id, portraitRef };
    });
  }

  private async deservesGuidedRetry(
    tx: Database,
    identityFilter: SQL<unknown> | undefined,
  ): Promise<boolean> {
    const [row] = await tx
      .select({
        negatives: sql<number>`count(*) filter (where ${generationRatings.id} is not null or ${generationSetRatings.id} is not null)::int`,
        exemptions: sql<number>`count(*) filter (where ${generationJobs.budgetBucket} = 'exempt')::int`,
      })
      .from(generationJobs)
      .leftJoin(
        generationRatings,
        and(eq(generationRatings.jobId, generationJobs.id), eq(generationRatings.verdict, 'ruim')),
      )
      .leftJoin(
        generationSetRatings,
        and(eq(generationSetRatings.jobId, generationJobs.id), eq(generationSetRatings.samePet, false)),
      )
      .where(identityFilter);
    return (row?.negatives ?? 0) > 0 && (row?.exemptions ?? 0) === 0;
  }

  async createWithinDailyLimits(
    row: NewGenerationJob & { generationUnits: number },
    sessionLimit: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const identityFilter = row.requestedBy
        ? eq(generationJobs.requestedBy, row.requestedBy)
        : row.appInstanceId
          ? eq(generationJobs.appInstanceId, row.appInstanceId)
          : eq(generationJobs.anonSessionId, row.anonSessionId!);
      const previousIdentityFilter = row.requestedBy && row.anonSessionId
        ? or(
          eq(generationJobs.requestedBy, row.requestedBy),
          eq(generationJobs.anonSessionId, row.anonSessionId),
        )!
        : identityFilter;
      const previous = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(previousIdentityFilter);
      const hasPrevious = (previous[0]?.count ?? 0) > 0;
      const budgetBucket = classifyGenerationBucket(
        hasPrevious,
        hasPrevious ? await this.deservesGuidedRetry(tx, previousIdentityFilter) : false,
      );
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` }).from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const bucket = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          budgetBucket === 'acquisition'
            ? eq(generationJobs.budgetBucket, 'acquisition')
            : or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      const session = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          identityFilter,
          GenerationRepository.BILLABLE,
        ));
      const exhaustion = generationBudgetExhaustion(
        budgetBucket,
        {
          global: global[0]?.units ?? 0,
          acquisition: budgetBucket === 'acquisition' ? (bucket[0]?.units ?? 0) : 0,
          regeneration: budgetBucket === 'regeneration' ? (bucket[0]?.units ?? 0) : 0,
        },
        row.generationUnits,
        limits,
      );
      if (exhaustion) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          ...exhaustion,
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
      if ((session[0]?.count ?? 0) >= sessionLimit) {
        throw new HttpException({
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          code: 'generation_session_quota_exhausted',
          bucket: 'session',
          limit: sessionLimit,
        }, HttpStatus.TOO_MANY_REQUESTS);
      }
      await tx.insert(generationJobs).values({ ...row, budgetBucket });
    });
  }

  private static readonly ELIGIBLE_FOR_EXPRESSION_SET = and(isNull(pets.deletedAt), isNotNull(pets.avatarUri));

  private static petMembershipOf(userId: string): SQL | undefined {
    return and(eq(petMembers.petId, pets.id), eq(petMembers.userId, userId));
  }

  async hasPetEligibleForSignupMiniSet(userId: string): Promise<boolean> {
    const [found] = await this.db
      .select({ id: pets.id })
      .from(pets)
      .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
      .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET)
      .limit(1);
    return Boolean(found);
  }

  async createSignupMiniSetsWithinDailyLimits(
    userId: string,
    sessionLimit: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: SignupMiniSetSkipReason | null }> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const regeneration = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      const session = await tx.select({ count: sql<number>`count(*)::int` }).from(generationJobs)
        .where(and(
          gte(generationJobs.createdAt, since),
          eq(generationJobs.requestedBy, userId),
          or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket)),
        ));
      const eligiblePets = await tx.select({ id: pets.id, avatarUri: pets.avatarUri }).from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET);
      let globalUnits = global[0]?.units ?? 0;
      let regenerationUnits = regeneration[0]?.units ?? 0;
      let sessionCount = session[0]?.count ?? 0;
      const created: GenerationJobRow[] = [];
      let sawQuotaExhausted = false;
      let sawNoConsentedSource = false;
      let sawExisting = false;

      for (const pet of eligiblePets) {
        const [existing] = await tx.select({ id: generationJobs.id }).from(generationJobs).where(and(
          eq(generationJobs.petId, pet.id), eq(generationJobs.mode, 'set'), eq(generationJobs.generationUnits, 3),
        )).limit(1);
        if (existing) {
          sawExisting = true;
          continue;
        }
        const exhausted = sessionCount >= sessionLimit || generationBudgetExhaustion(
          'regeneration',
          { global: globalUnits, acquisition: 0, regeneration: regenerationUnits },
          3,
          limits,
        );
        if (exhausted) {
          sawQuotaExhausted = true;
          this.logger.warn(
            { userId, sessionCount, sessionLimit, globalUnits, regenerationUnits },
            'signup mini-set interrompido por teto de cota: pets elegíveis ficaram sem set',
          );
          break;
        }
        const source = await this.findConsentedSourcePortrait(tx, userId, pet);
        if (!source) {
          sawNoConsentedSource = true;
          continue;
        }

        const [job] = await tx.insert(generationJobs).values({
          id: genId(), status: 'queued', style: source.style, mode: 'set', generationUnits: 3,
          budgetBucket: 'regeneration',
          inputPhotoRef: source.sourceRef, petId: pet.id, requestedBy: userId, anonSessionId: null,
          consentAcceptedAt: source.consentAcceptedAt, consentPolicyVersion: source.consentPolicyVersion,
        }).returning();
        if (job) created.push(job);
        globalUnits += 3;
        regenerationUnits += 3;
        sessionCount += 1;
      }
      const skipReason: SignupMiniSetSkipReason | null = created.length > 0
        ? null
        : eligiblePets.length === 0
          ? 'no_eligible_pet'
          : sawQuotaExhausted
            ? 'daily_quota'
            : sawNoConsentedSource
              ? 'no_consented_source'
              : sawExisting
                ? 'already_delivered'
                : 'no_eligible_pet';
      return { jobs: created, skipReason };
    });
  }

  private async findConsentedSourcePortrait(
    tx: Database,
    userId: string,
    pet: { id: string; avatarUri: string | null },
  ): Promise<{
    style: string;
    sourceRef: string;
    consentAcceptedAt: Date;
    consentPolicyVersion: string;
  } | null> {
    const avatarRef = pet.avatarUri ? this.storage.canonicalRef(pet.avatarUri) : null;
    if (!avatarRef) return null;

    const [source] = await tx.select({
      style: generationJobs.style,
      portraitUrl: sql<string>`${generationJobs.result}->>'portraitUrl'`,
      consentAcceptedAt: generationJobs.consentAcceptedAt,
      consentPolicyVersion: generationJobs.consentPolicyVersion,
    }).from(generationJobs).where(and(
      or(
        eq(generationJobs.petId, pet.id),
        and(
          eq(generationJobs.requestedBy, userId),
          sql`${generationJobs.result}->>'portraitUrl' = ${avatarRef}`,
        ),
      ),
      eq(generationJobs.status, 'done'), eq(generationJobs.mode, 'single'),
      isNotNull(generationJobs.consentAcceptedAt), isNotNull(generationJobs.consentPolicyVersion),
    )).orderBy(desc(generationJobs.createdAt)).limit(1);
    if (!source?.consentAcceptedAt || !source.consentPolicyVersion || !source.portraitUrl) return null;

    const sourceRef = this.storage.canonicalRef(source.portraitUrl);
    if (!sourceRef) return null;

    return {
      style: source.style,
      sourceRef,
      consentAcceptedAt: source.consentAcceptedAt,
      consentPolicyVersion: source.consentPolicyVersion,
    };
  }

  async createFullExpressionSetsWithinDailyLimits(
    userId: string,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<{ jobs: GenerationJobRow[]; skipReason: FullExpressionSetSkipReason | null }> {
    const units = FULL_SET_EXPRESSIONS.length;
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const proFull = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          eq(generationJobs.budgetBucket, 'pro_full'),
        ));
      const eligiblePets = await tx.select({ id: pets.id, avatarUri: pets.avatarUri }).from(pets)
        .innerJoin(petMembers, GenerationRepository.petMembershipOf(userId))
        .where(GenerationRepository.ELIGIBLE_FOR_EXPRESSION_SET);

      let globalUnits = global[0]?.units ?? 0;
      let proFullUnits = proFull[0]?.units ?? 0;
      const created: GenerationJobRow[] = [];
      let sawQuotaExhausted = false;
      let sawNoConsentedSource = false;
      let sawExisting = false;

      for (const pet of eligiblePets) {
        const [existing] = await tx.select({ id: generationJobs.id }).from(generationJobs).where(and(
          eq(generationJobs.petId, pet.id), eq(generationJobs.mode, 'set'), eq(generationJobs.generationUnits, units),
        )).limit(1);
        if (existing) {
          sawExisting = true;
          continue;
        }

        if (isProFullBudgetExhausted({ global: globalUnits, proFull: proFullUnits }, units, limits)) {
          sawQuotaExhausted = true;
          this.logger.warn(
            { userId, globalUnits, proFullUnits, limits },
            'set completo Pro interrompido por teto de orçamento: pets elegíveis ficaram sem set (#111)',
          );
          break;
        }

        const source = await this.findConsentedSourcePortrait(tx, userId, pet);
        if (!source) {
          sawNoConsentedSource = true;
          continue;
        }

        const [job] = await tx.insert(generationJobs).values({
          id: genId(), status: 'queued', style: source.style, mode: 'set', generationUnits: units,
          budgetBucket: 'pro_full',
          inputPhotoRef: source.sourceRef, petId: pet.id, requestedBy: userId, anonSessionId: null,
          consentAcceptedAt: source.consentAcceptedAt, consentPolicyVersion: source.consentPolicyVersion,
        }).returning();
        if (job) created.push(job);
        globalUnits += units;
        proFullUnits += units;
      }

      const skipReason: FullExpressionSetSkipReason | null = created.length > 0
        ? null
        : eligiblePets.length === 0
          ? 'no_eligible_pet'
          : sawQuotaExhausted
            ? 'daily_quota'
            : sawNoConsentedSource
              ? 'no_consented_source'
              : sawExisting
                ? 'already_delivered'
                : 'no_eligible_pet';
      return { jobs: created, skipReason };
    });
  }

  async get(id: string): Promise<GenerationJobRow | null> {
    const rows = await this.db.select().from(generationJobs).where(eq(generationJobs.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async reserveRetryUnits(
    id: string,
    units: number,
    { limits, since }: GenerationQuotaWindow,
  ): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      const [job] = await tx.select({ budgetBucket: generationJobs.budgetBucket })
        .from(generationJobs).where(eq(generationJobs.id, id)).limit(1);
      if (!job) return false;
      const global = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs)
        .where(and(gte(generationJobs.createdAt, since), GenerationRepository.BILLABLE));
      const globalUnits = global[0]?.units ?? 0;

      if (job.budgetBucket === 'pro_full') {
        const proFull = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
          .from(generationJobs).where(and(
            gte(generationJobs.createdAt, since),
            GenerationRepository.BILLABLE,
            eq(generationJobs.budgetBucket, 'pro_full'),
          ));
        if (isProFullBudgetExhausted({ global: globalUnits, proFull: proFull[0]?.units ?? 0 }, units, limits)) {
          return false;
        }
        await tx.update(generationJobs).set({
          generationUnits: sql`${generationJobs.generationUnits} + ${units}`,
          updatedAt: new Date(),
        }).where(eq(generationJobs.id, id));
        return true;
      }

      const budgetBucket = job.budgetBucket ?? 'regeneration';
      const bucket = await tx.select({ units: sql<number>`coalesce(sum(${generationJobs.generationUnits}), 0)::int` })
        .from(generationJobs).where(and(
          gte(generationJobs.createdAt, since),
          GenerationRepository.BILLABLE,
          budgetBucket === 'regeneration'
            ? or(eq(generationJobs.budgetBucket, 'regeneration'), isNull(generationJobs.budgetBucket))
            : eq(generationJobs.budgetBucket, 'acquisition'),
        ));
      if (generationBudgetExhaustion(
        budgetBucket,
        {
          global: globalUnits,
          acquisition: budgetBucket === 'acquisition' ? (bucket[0]?.units ?? 0) : 0,
          regeneration: budgetBucket === 'regeneration' ? (bucket[0]?.units ?? 0) : 0,
        },
        units,
        limits,
      )) return false;

      await tx.update(generationJobs).set({
        generationUnits: sql`${generationJobs.generationUnits} + ${units}`,
        updatedAt: new Date(),
      }).where(eq(generationJobs.id, id));
      return true;
    });
  }

  async takeNextQueued(): Promise<GenerationJobRow | null> {
    const res = await this.db.execute<{ id: string }>(sql`
      UPDATE generation_jobs SET status = 'processing', updated_at = now()
      WHERE id = (
        SELECT id FROM generation_jobs
        WHERE status = 'queued'
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id`);
    const id = res.rows[0]?.id;
    return id ? this.get(id) : null;
  }

  async update(id: string, patch: Partial<GenerationJobRow>): Promise<GenerationJobRow | null> {
    await this.db
      .update(generationJobs)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(generationJobs.id, id));
    return this.get(id);
  }

  async markStalledAsFailed(id: string, failureRequestId: string): Promise<GenerationJobRow | null> {
    const updated = await this.db
      .update(generationJobs)
      .set({
        status: 'failed',
        stage: null,
        error: 'generation_stalled',
        failureRequestId,
        updatedAt: new Date(),
      })
      .where(and(eq(generationJobs.id, id), eq(generationJobs.status, 'processing')))
      .returning({ id: generationJobs.id });
    return updated[0] ? this.get(updated[0].id) : null;
  }

  async withResultPersistenceLock<T>(
    job: Pick<GenerationJobRow, 'petId' | 'requestedBy'>,
    persist: () => Promise<T>,
  ): Promise<{ allowed: false } | { allowed: true; value: T }> {
    return this.db.transaction(async (tx) => {
      if (job.petId) {
        const [activePet] = await tx
          .select({ id: pets.id })
          .from(pets)
          .where(and(
            eq(pets.id, job.petId),
            isNull(pets.deletedAt),
            exists(tx.select({ petId: petMembers.petId }).from(petMembers)
              .where(eq(petMembers.petId, job.petId))),
          ))
          .for('key share')
          .limit(1);
        if (!activePet) return { allowed: false };
      } else if (job.requestedBy) {
        const [activeUser] = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.id, job.requestedBy), isNull(users.deletedAt)))
          .for('key share')
          .limit(1);
        if (!activeUser) return { allowed: false };
      }

      await tx.execute(sql`SELECT pg_advisory_xact_lock(117)`);
      return { allowed: true, value: await persist() };
    });
  }

  async recordStage(metric: NewGenerationStageMetric): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.insert(generationStageMetrics).values(metric);
      await tx.update(generationJobs).set({
        totalCostUsd: sql`${generationJobs.totalCostUsd} + ${metric.costUsd}`,
        updatedAt: new Date(),
      }).where(eq(generationJobs.id, metric.jobId));
    });
  }

  async belongsToSession(id: string, anonSessionId: string): Promise<boolean> {
    const rows = await this.db.select({ id: generationJobs.id }).from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.anonSessionId, anonSessionId))).limit(1);
    return rows.length === 1;
  }

  async belongsToUser(id: string, userId: string): Promise<boolean> {
    const rows = await this.db.select({ id: generationJobs.id }).from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.requestedBy, userId))).limit(1);
    return rows.length === 1;
  }

  async experimentSummary(): Promise<{ averageCostUsd: number; likenessPassRate: number | null }> {
    const result = await this.db.execute<{ average_cost_usd: string | null; likeness_pass_rate: string | null }>(sql`
      WITH costs AS (
        SELECT job_id, SUM(cost_usd) AS total_cost_usd
        FROM generation_stage_metrics GROUP BY job_id
      ), cost_summary AS (
        SELECT AVG(costs.total_cost_usd) AS average_cost_usd
        FROM generation_jobs LEFT JOIN costs ON costs.job_id = generation_jobs.id
        WHERE generation_jobs.status = 'done'
      ), rating_summary AS (
        SELECT AVG(CASE WHEN generation_ratings.verdict = 'legal' THEN 1.0 ELSE 0.0 END)
          AS likeness_pass_rate
        FROM generation_ratings
        INNER JOIN generation_jobs ON generation_jobs.id = generation_ratings.job_id
        WHERE generation_jobs.status = 'done'
      )
      SELECT cost_summary.average_cost_usd::text AS average_cost_usd,
        rating_summary.likeness_pass_rate::text AS likeness_pass_rate
      FROM cost_summary CROSS JOIN rating_summary
    `);
    const row = result.rows[0];
    return {
      averageCostUsd: Number(row?.average_cost_usd ?? 0),
      likenessPassRate: row?.likeness_pass_rate == null ? null : Number(row.likeness_pass_rate),
    };
  }
}

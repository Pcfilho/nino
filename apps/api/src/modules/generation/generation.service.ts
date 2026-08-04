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

  // Enfileira e RETORNA NA HORA (não chama o generator) — evita timeout. O trabalho pesado
  // roda no processor (in-process em dev, Cloud Tasks em prod).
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
      // Orientação aplicada aos pixels e metadados descartados ANTES do primeiro `put` (#393): a
      // foto original pode trazer a geolocalização da casa do tutor no EXIF, e o único jeito de
      // ela não vazar é nunca chegar ao bucket.
      const safe = await this.sanitizePhoto(raw.bytes, raw.contentType);
      inputPhotoRef = await this.storage.put(`jobs/${id}/input`, safe.bytes, safe.contentType);
    } else if (!this.storage.owns(inputPhotoRef)) {
      // SSRF: só aceita data-url (sobe pro storage aqui) ou URL que já pertence ao storage
      // configurado (signed upload prévio) — nunca busca uma URL arbitrária do cliente.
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

  /**
   * Falha FECHADA: foto que não conseguimos decodificar não é gravada. Guardar bytes que não
   * inspecionamos deixaria passar exatamente o EXIF que esta sanitização existe para remover — e
   * o erro é do cliente (arquivo corrompido, formato exótico), então 400, não 500.
   */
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

  /**
   * Amarra à conta recém-criada a geração que a pessoa fez antes de ter conta (#366). A janela sai
   * da mesma env que rege a retenção anônima: job que já passou do prazo de eliminação não deveria
   * poder ser reclamado — seria ressuscitar dado que o sistema promete descartar.
   */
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
      // A sessão tem job que este usuário NÃO levou: ou outra conta reclamou antes (o id é
      // credencial ao portador e vaza para a telemetria), ou o job caiu fora da janela. Nos dois
      // casos alguém perdeu a própria geração em silêncio — e silêncio aqui é o defeito.
      this.logger.warn(
        { userId, matched, claimed, withinDays },
        'reclaim parcial da sessão anônima: jobs casaram a sessão mas não foram amarrados',
      );
    }
    return claimed;
  }

  /**
   * O cartoon do funil atravessa o signup e vira o retrato do pet (#522).
   *
   * Chamado dos DOIS lados da ponte — depois do reclaim e depois de `POST /pets` — porque a ordem
   * entre eles não é garantida pelo contrato. É idempotente: sem pet sem avatar, ou sem job
   * anônimo solto, não faz nada e devolve `null`.
   */
  async adoptAnonymousPortrait(userId: string): Promise<string | null> {
    const adopted = await this.repo.adoptAnonymousPortrait(userId);
    if (!adopted) return null;
    this.analytics.track({ userId }, 'anonymous_portrait_adopted', { pet_id: adopted.petId });
    return adopted.portraitRef;
  }

  /** Checagem barata que decide se vale abrir a transação pesada do mini-set (#495). */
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

  /**
   * Set completo Pro (#111). Chamado pelo `EntitlementService` quando um evento server-authoritative
   * do RevenueCat confirma `pro` — NUNCA por uma requisição do cliente, e nunca por
   * `useBilling().isPro()` (decorativo, #206). A idempotência por pet mora no repositório
   * (`createFullExpressionSetsWithinDailyLimits`); este método é passthrough + instrumentação, no
   * mesmo molde do mini-set.
   */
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

  /**
   * #506: sem Cloud Tasks (ADR 0005/#509, ainda não implementado) não existe worker nenhum que
   * retome um job cuja instância morreu no meio do processamento — ele fica `processing` PARA
   * SEMPRE, e hoje o único motivo de ele avançar é o poll do próprio tutor mantendo a instância viva
   * (medido no bug bash de 2026-07-25: a CPU que gerou a imagem foi a CPU que o poll comprou).
   *
   * Esta função aproveita EXATAMENTE esse poll — que já roda a cada ~1,5s enquanto o tutor olha o
   * reveal — em vez de inventar um scheduler novo: se um job `processing` não teve NENHUM sinal de
   * vida (nem troca de estágio, nem conclusão — os dois tocam `updated_at`) por mais tempo que o
   * pior caso plausível do pipeline já com os tetos de rede da #491, ele está morto, não lento.
   * Marcar como `failed` aqui é o que deixa o app oferecer "tentar de novo" (balde `job-pipeline`
   * em `generationErrors.ts` do mobile) em vez de girar pra sempre.
   *
   * NÃO é a varredura de órfãos da #509: não há claim atômico contra outra instância disputando o
   * mesmo job via Cloud Tasks, só a guarda condicional (`WHERE status = 'processing'` no repo)
   * contra a corrida com o processor desta MESMA instância terminando entre a leitura e esta
   * escrita. Risco aceito e registrado, não descoberto depois: se o job de fato ainda estivesse
   * processando quando isto dispara — só possível excedendo a margem do teto default —, o processor
   * real sobrescreve o resultado quando terminar; a única perda é o tutor já ter visto "falhou" e
   * talvez pedido uma segunda geração paga em cima da que secretamente terminou.
   */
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
    if (!healed) return job; // corrida: o processor real terminou entre a leitura e esta escrita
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

  // Processor: drena 1 job. Idempotente (claim atômico). Erro terminal de domínio vs retryável
  // será distinguido em 1B (PetNotDetectedError → failed sem retry).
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
      // Enquanto não houver agendador (#422), o momento confiável de olhar o saldo da Recraft é
      // quando o pipeline ACABOU de usá-la — que é exatamente quando saldo baixo importa. Fora do
      // caminho de resposta e sem poder derrubar um job já concluído.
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
      // A foto ruim é a falha nº1 do funil e a única que o usuário consegue consertar. Ela precisa
      // chegar como CAUSA distinguível — colapsá-la em `generation_failed` obrigava a tela a
      // oferecer "tente de novo" justamente quando a saída certa é "tira outra foto" (#342).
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
    // Somente a foto original criada para este job é transitória. Mini-sets reutilizam
    // `jobs/<source>/heroi.png` como input e esse cartoon deve sobreviver com a conta.
    if (!ref || !isJobInputStorageRef(ref, job.id)) return;
    try {
      await this.storage.delete(ref);
    } catch (error) {
      // O job já está concluído e não pode virar failed por falha de limpeza. Mas desistir aqui
      // vazava a foto para sempre: o comentário anterior apostava numa lifecycle rule do bucket
      // que MEDI não existir (`gs://nino-assets` não tem lifecycle_config), e que nem daria para
      // escrever — lifecycle do GCS casa por prefixo, e `jobs/` também guarda os cartoons, que
      // devem sobreviver. Então a intenção vai para o outbox e a varredura termina o serviço.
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

  /**
   * Em `stub` o teto GLOBAL é dispensado (#126, critério 4).
   *
   * O cap global existe para proteger DINHEIRO — ele é a única coisa entre o projeto e uma conta de
   * nuvem sem teto. Em `stub` não há provider, não há chamada paga e não há centavo em risco, mas
   * o contador subia igual: exercitar o funil de ponta a ponta consumia a cota que protege o gasto
   * em `real`, e depois de 25 execuções o ambiente de teste ficava morto até o dia virar (UTC).
   * Isso cobrava o preço da proteção exatamente onde ela não protege nada — e testabilidade é o
   * que mais falta aqui, com App Check trancando produção e sem staging.
   *
   * Consequência que vale dizer em voz alta em vez de deixar implícita: o teto de AQUISIÇÃO é o
   * próprio global (ver `generationBudgetExhaustion`), então dispensar um dispensa o outro. O que
   * CONTINUA valendo em stub é o teto de REGERAÇÃO (10) e o de SESSÃO — os dois existem contra
   * abuso, não contra gasto, e precisam seguir exercitáveis porque a tela renderiza o 429 deles.
   */
  /**
   * O estado dos tetos para o script de ops (#399): tetos base da env, campanha em vigor e tetos
   * efetivos, com leitura FRESCA (sem o cache do caminho quente). Existe aqui, e não no script,
   * porque `budgetLimits()` é a única fonte de qual é o teto base — repetir aquela regra no script
   * criaria duas verdades que divergem no primeiro ajuste.
   */
  async describeQuota(now = new Date()): Promise<{ base: GenerationBudgetLimits } & ResolvedQuotaWindow> {
    const base = this.budgetLimits();
    return { base, ...(await this.campaigns.describe(base, now)) };
  }

  /**
   * Os tetos base da env, DEPOIS passados pela campanha em vigor (#399) — que só sabe subi-los e
   * adiantar o início da contagem do dia. Uma consulta por admissão, cacheada por 30s no
   * `GenerationCampaignService`; sem campanha aberta, o resultado é exatamente o de antes.
   */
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
      // #111: balde do set completo Pro. `effectiveProFullLimit` reserva `acquisitionReserve +
      // regeneration` do global ANTES deste número valer — ver o comentário em `env.ts`.
      proFull: this.config.get<number>('GENERATION_DAILY_PRO_FULL_LIMIT', 20),
    };
  }
}

/**
 * Deriva o TIER de um job `mode='set'` só a partir de `generationUnits` — o mesmo truque que já
 * existia embutido no `=== 3` antes do #111, agora nomeado e estendido ao set completo Pro (4
 * expressões, `FULL_SET_EXPRESSIONS.length`). `null` para `single` ou para qualquer contagem que
 * não bata com um tier conhecido (ex.: o `mode='set'` genérico do `/generation` direto, que pede
 * TODAS as `PET_EXPRESSIONS` — 5, incluindo o herói).
 */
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

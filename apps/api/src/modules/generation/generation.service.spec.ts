import { BadRequestException } from '@nestjs/common';
import {
  isGenerationGuardErrorCode,
  type EnqueueGeneration,
  type GenerationJobStage,
  type SignupMiniSetSkipReason,
} from '@nino/shared';

import { PetNotDetectedError } from './pipeline/pet.schema';

import type { GenerationJobRow } from '../../db/schema/generation-jobs';
import { GenerationService } from './generation.service';
import type { FullExpressionSetSkipReason, GenerationRepository } from './generation.repository';
import type { Generator } from './generator.port';
import type { ConfigService } from '@nestjs/config';
import type { QueuePort } from './queue.port';
import { InMemoryStorage } from './storage.port';
import type { GenerationAnalyticsService } from './generation-analytics.service';
import type { GenerationBudgetLimits, GenerationQuotaWindow } from './generation-budget';
import type { GenerationCampaignService } from './generation-campaign.service';
import type { StorageDeletionRepository } from '../storage-retention/storage-deletion.repository';
import sharp from 'sharp';

// Início da janela de contagem do dia (00:00 UTC) — o duplo de GenerationCampaignService devolve
// isto como `since` quando não há campanha em vigor, igual ao que o repositório calculava
// internamente antes do #399 separar `since` de `limits`.
function startOfUtcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

// Repo fake in-memory (sem Postgres) — testes unit do fluxo do service.
class FakeRepo {
  jobs = new Map<string, GenerationJobRow>();
  retryReservations: number[] = [];
  stageUpdates: GenerationJobStage[] = [];
  allowRetry = true;
  allowResultPersistence = true;
  async create(row: GenerationJobRow) {
    this.jobs.set(row.id, { ...row });
  }
  lastLimits: GenerationBudgetLimits | null = null;
  lastWindowSince: Date | null = null;
  async createWithinDailyLimits(row: GenerationJobRow, _sessionLimit: number, window: GenerationQuotaWindow) {
    this.lastLimits = window.limits;
    this.lastWindowSince = window.since;
    return this.create(row);
  }
  signupJobs: GenerationJobRow[] = [];
  // #494: o motivo que o FAKE devolve quando não há job — configurável por teste, para provar que
  // o service é um PASSTHROUGH e não decide nada por conta própria. Default realista: sem jobs
  // configurados, o cenário mais comum do fake é "não há pet elegível".
  signupSkipReason: SignupMiniSetSkipReason | null = 'no_eligible_pet';
  async createSignupMiniSetsWithinDailyLimits() {
    for (const job of this.signupJobs) this.jobs.set(job.id, job);
    return {
      jobs: this.signupJobs,
      skipReason: this.signupJobs.length > 0 ? null : this.signupSkipReason,
    };
  }
  // Set completo Pro (#111) — mesmo molde do mini-set acima: o FAKE só devolve o que o teste
  // configurou, provando que o SERVICE é passthrough (não decide skipReason por conta própria).
  fullSetJobs: GenerationJobRow[] = [];
  fullSetSkipReason: FullExpressionSetSkipReason | null = 'no_eligible_pet';
  lastFullSetLimits: GenerationBudgetLimits | null = null;
  async createFullExpressionSetsWithinDailyLimits(_userId: string, window: GenerationQuotaWindow) {
    this.lastFullSetLimits = window.limits;
    for (const job of this.fullSetJobs) this.jobs.set(job.id, job);
    return {
      jobs: this.fullSetJobs,
      skipReason: this.fullSetJobs.length > 0 ? null : this.fullSetSkipReason,
    };
  }
  // Elegibilidade POR TUTOR (#495), com estado em vez de valor fixo. O curto-circuito só existe se
  // o service devolver o que o REPO disse: um passthrough trocado por constante — ou que perdesse o
  // `userId` no caminho — passa por baixo de um `mockResolvedValue(true)`, e passou: a mutação
  // `return Promise.resolve(true)` deixava 361 testes verdes.
  tutoresComPetElegivel = new Set<string>();
  async hasPetEligibleForSignupMiniSet(userId: string) {
    return this.tutoresComPetElegivel.has(userId);
  }
  async get(id: string) {
    return this.jobs.get(id) ?? null;
  }
  async takeNextQueued() {
    for (const j of this.jobs.values()) {
      if (j.status === 'queued') {
        j.status = 'processing';
        return j;
      }
    }
    return null;
  }
  async update(id: string, patch: Partial<GenerationJobRow>) {
    const j = this.jobs.get(id);
    if (!j) return null;
    if (patch.stage) this.stageUpdates.push(patch.stage);
    Object.assign(j, patch);
    return j;
  }
  async recordStage() {}
  async reserveRetryUnits(id: string, units: number) {
    this.retryReservations.push(units);
    if (!this.allowRetry) return false;
    const job = this.jobs.get(id);
    if (job) job.generationUnits += units;
    return true;
  }
  async belongsToSession(id: string, anonSessionId: string) {
    return (await this.get(id))?.anonSessionId === anonSessionId;
  }
  async belongsToUser(id: string, userId: string) {
    return (await this.get(id))?.requestedBy === userId;
  }
  async withResultPersistenceLock<T>(_job: GenerationJobRow, persist: () => Promise<T>) {
    return this.allowResultPersistence
      ? { allowed: true as const, value: await persist() }
      : { allowed: false as const };
  }
  // #506: espelha a guarda condicional REAL do repositório (`WHERE status = 'processing'`) — se o
  // job já saiu de `processing` entre a leitura e esta chamada, é no-op (null), igual ao banco.
  // `allowMarkStalled = false` simula a corrida perdida (o processor real venceu) sem precisar de
  // concorrência de verdade num teste síncrono.
  markStalledCalls: string[] = [];
  allowMarkStalled = true;
  async markStalledAsFailed(id: string, failureRequestId: string) {
    this.markStalledCalls.push(id);
    if (!this.allowMarkStalled) return null;
    const j = this.jobs.get(id);
    if (!j || j.status !== 'processing') return null;
    Object.assign(j, { status: 'failed', stage: null, error: 'generation_stalled', failureRequestId });
    return j;
  }
}

const consent = { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' };
// JPEG 2x2 REAL. Desde a #393 o enqueue sanitiza a foto (aplica a orientação do EXIF aos pixels e
// descarta os metadados) e falha FECHADO no que não decodifica — então uma fixture de bytes falsos
// deixaria de exercitar o caminho de verdade e passaria a testar só a rejeição.
const REAL_JPEG_DATA_URL =
  'data:image/jpeg;base64,' +
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAACAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const req: EnqueueGeneration = {
  photo: REAL_JPEG_DATA_URL,
  style: 'pixar',
  mode: 'single',
  anonSessionId: 'session-1',
  consent,
};

const detectedSchema = {
  petDetected: true,
  confidence: 0.9,
  species: 'dog' as const,
};

async function validCutoutDataUrl() {
  const bytes = await sharp({
    create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).composite([{ input: Buffer.from('<svg width="256" height="256"><rect x="64" y="64" width="128" height="128" fill="red"/></svg>') }])
    .webp()
    .toBuffer();
  return `data:image/webp;base64,${bytes.toString('base64')}`;
}

function makeService(configValues: Record<string, unknown> = {}) {
  const repo = new FakeRepo();
  const generator: Generator = {
    generate: jest.fn().mockResolvedValue({
      portraitUrl: 'stub://portrait/pixar/heroi.png',
      schema: detectedSchema,
    }),
  };
  const queue: QueuePort = { schedule: jest.fn() }; // no-op: não dispara processNext sozinho
  const storage = new InMemoryStorage('http://bucket.local');
  const analytics = { track: jest.fn() } as unknown as GenerationAnalyticsService;
  // Fake do outbox de exclusão (#392) — schedule() só precisa ser espionável; quem exercita o
  // comportamento real do outbox é a suíte do StorageDeletionRepository.
  const storageDeletions = {
    schedule: jest.fn().mockResolvedValue(1),
  } as unknown as StorageDeletionRepository;
  // Duplo do #399: sem campanha em vigor, devolve os tetos base intocados e a janela padrão
  // (00:00 UTC), reproduzindo o comportamento de antes de a campanha existir.
  const campaigns = {
    resolve: jest.fn(async (limits: GenerationBudgetLimits) => ({
      limits, since: startOfUtcDay(), campaign: null,
    })),
    describe: jest.fn(async (limits: GenerationBudgetLimits) => ({
      limits, since: startOfUtcDay(), campaign: null,
    })),
    invalidate: jest.fn(),
  } as unknown as GenerationCampaignService;
  const svc = new GenerationService(
    repo as unknown as GenerationRepository,
    { get: (key: string, fallback: unknown) => configValues[key] ?? (key === 'GENERATION_QC_RETRY_BACKOFF_MS' ? 0 : fallback) } as ConfigService,
    generator,
    queue,
    storage,
    analytics,
    storageDeletions,
    // Saldo da Recraft (#357) é observabilidade fora do caminho: o duplo só precisa não explodir.
    { refreshIfStale: jest.fn().mockResolvedValue({ credits: null, checkedAt: null, low: false, error: null }) } as never,
    campaigns,
  );
  return { svc, repo, generator, queue, storage, analytics, storageDeletions, campaigns };
}

describe('GenerationService', () => {
  it('repassa uma política configurada sem depender dos valores default', async () => {
    const { svc, repo } = makeService({
      GENERATION_MODE: 'real',
      GENERATION_DAILY_GLOBAL_LIMIT: 12,
      GENERATION_DAILY_ACQUISITION_RESERVE: 7,
      GENERATION_DAILY_REGENERATION_LIMIT: 5,
      GENERATION_DAILY_PRO_FULL_LIMIT: 9,
    });

    await svc.enqueue(req);

    expect(repo.lastLimits).toEqual({ global: 12, acquisitionReserve: 7, regeneration: 5, proFull: 9 });
  });

  it('materializa referências privadas apenas na view e preserva o valor persistido', async () => {
    const { svc, repo, storage } = makeService();
    const job = await svc.enqueue(req);
    const ref = await storage.put(`jobs/${job.id}/heroi.png`, Buffer.from('image'), 'image/png');
    await repo.update(job.id, {
      status: 'done',
      result: { portraitUrl: ref, schema: detectedSchema },
    });
    jest.spyOn(storage, 'deliveryUrl').mockResolvedValueOnce('https://signed.example/hero');

    const view = await svc.getView(job.id);

    expect(view?.result?.portraitUrl).toBe('https://signed.example/hero');
    expect((await repo.get(job.id))?.result?.portraitUrl).toBe(ref);
  });

  it('enqueue cria job queued e NÃO chama o generator (agenda processamento)', async () => {
    const { svc, generator, queue, analytics } = makeService();
    const job = await svc.enqueue(req);
    expect(job.status).toBe('queued');
    expect(generator.generate).not.toHaveBeenCalled();
    expect(queue.schedule).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith(
      { userId: undefined, anonSessionId: 'session-1' },
      'generation_started',
      expect.objectContaining({ generation_job_id: job.id, generation_mode: 'single' }),
    );
  });

  it('enqueue set reserva 5 unidades globais e mantém uma unidade de quota da sessão', async () => {
    const { svc } = makeService();
    const job = await svc.enqueue({ ...req, mode: 'set' });
    expect(job.mode).toBe('set');
    expect(job.generationUnits).toBe(5);
  });

  it('primeiro login enfileira mini-set de 3 e instrumenta o tier free', async () => {
    const { svc, repo, queue, analytics } = makeService();
    repo.signupJobs = [{
      id: '01900000-0000-7000-8000-000000000010', petId: '01900000-0000-7000-8000-000000000020',
      requestedBy: '01900000-0000-7000-8000-000000000030', anonSessionId: null,
      status: 'queued', style: 'pixar', mode: 'set', generationUnits: 3, budgetBucket: 'regeneration',
      inputPhotoRef: 'https://bucket/hero.png', inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
      consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
    }];

    const result = await svc.enqueueSignupMiniSets('01900000-0000-7000-8000-000000000030');

    expect(result.jobs).toHaveLength(1);
    expect(result.skipReason).toBeNull();
    expect(queue.schedule).toHaveBeenCalledTimes(1);
    expect(analytics.track).toHaveBeenCalledWith(
      { userId: '01900000-0000-7000-8000-000000000030' },
      'expression_set_enqueued',
      expect.objectContaining({ tier: 'mini', expression_count: 3 }),
    );
  });

  // #494: o seam service→repo, do mesmo jeito que a #495 cobriu para `hasPetEligibleForSignupMiniSet`
  // logo abaixo. Sem esta cerca, `enqueueSignupMiniSets` poderia SILENCIAR o motivo do repo (não
  // repassar o campo) ou reescrevê-lo, e nenhum teste do controller pegaria — o controller spec
  // mocka o SERVICE inteiro, então nunca atravessa este método de verdade.
  it.each<SignupMiniSetSkipReason>(['no_eligible_pet', 'no_consented_source', 'daily_quota', 'already_delivered'])(
    'repassa o skipReason "%s" do repo sem reescrever', async (reason) => {
      const { svc, repo } = makeService();
      repo.signupJobs = [];
      repo.signupSkipReason = reason;

      const result = await svc.enqueueSignupMiniSets('01900000-0000-7000-8000-000000000030');

      expect(result.jobs).toHaveLength(0);
      expect(result.skipReason).toBe(reason);
    },
  );

  it('a checagem barata do mini-set devolve o que o REPO disse, para o TUTOR que perguntou (#495)', async () => {
    // O seam entre controller e repository era cego: o controller spec mocka o service, o
    // repository spec testa o repo, e ninguém provava que o service liga um no outro. Dava para
    // desligar o curto-circuito inteiro aqui — e com ele a proteção do `pg_advisory_xact_lock(117)`
    // — sem uma cerca sequer ficar vermelha.
    const { svc, repo } = makeService();
    const comPet = '01900000-0000-7000-8000-000000000040';
    const semPet = '01900000-0000-7000-8000-000000000041';
    repo.tutoresComPetElegivel.add(comPet);

    await expect(svc.hasPetEligibleForSignupMiniSet(comPet)).resolves.toBe(true);
    await expect(svc.hasPetEligibleForSignupMiniSet(semPet)).resolves.toBe(false);
  });

  it('worker limita o job free às 3 expressões e emite analytics de conclusão', async () => {
    const { svc, repo, generator, analytics } = makeService();
    repo.signupJobs = [{
      id: '01900000-0000-7000-8000-000000000011', petId: '01900000-0000-7000-8000-000000000021',
      requestedBy: '01900000-0000-7000-8000-000000000031', anonSessionId: null,
      status: 'queued', style: 'pixar', mode: 'set', generationUnits: 3, budgetBucket: 'regeneration',
      inputPhotoRef: 'https://bucket/hero.png', inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
      consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
    }];
    await svc.enqueueSignupMiniSets('01900000-0000-7000-8000-000000000031');

    await svc.processNext();

    expect(generator.generate).toHaveBeenCalledWith(
      expect.objectContaining({ expressions: ['soninho', 'feliz', 'celebracao'] }),
      expect.any(Function),
      expect.any(Function),
    );
    expect(analytics.track).toHaveBeenCalledWith(
      expect.objectContaining({ userId: '01900000-0000-7000-8000-000000000031' }),
      'expression_set_generated',
      expect.objectContaining({ tier: 'mini', expression_count: 3 }),
    );
  });

  it('preserva o cartoon reutilizado como input de mini-set', async () => {
    const { svc, repo, storage } = makeService();
    const sourceRef = await storage.put('jobs/source/heroi.png', Buffer.from('cartoon'), 'image/png');
    repo.signupJobs = [{
      id: '01900000-0000-7000-8000-000000000012', petId: '01900000-0000-7000-8000-000000000022',
      requestedBy: '01900000-0000-7000-8000-000000000032', anonSessionId: null,
      status: 'queued', style: 'pixar', mode: 'set', generationUnits: 3, budgetBucket: 'regeneration',
      inputPhotoRef: sourceRef, inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
      consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
    }];
    await svc.enqueueSignupMiniSets('01900000-0000-7000-8000-000000000032');

    await svc.processNext();

    await expect(storage.read(sourceRef)).resolves.toEqual({
      bytes: Buffer.from('cartoon'),
      contentType: 'image/png',
    });
  });

  describe('set completo Pro (#111)', () => {
    it('instrumenta o tier full e agenda o processamento', async () => {
      const { svc, repo, queue, analytics } = makeService();
      repo.fullSetJobs = [{
        id: '01900000-0000-7000-8000-000000000050', petId: '01900000-0000-7000-8000-000000000051',
        requestedBy: '01900000-0000-7000-8000-000000000052', anonSessionId: null,
        status: 'queued', style: 'pixar', mode: 'set', generationUnits: 4, budgetBucket: 'pro_full',
        inputPhotoRef: 'https://bucket/hero.png', inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
        consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
      }];

      const result = await svc.enqueueFullExpressionSets('01900000-0000-7000-8000-000000000052');

      expect(result.jobs).toHaveLength(1);
      expect(result.skipReason).toBeNull();
      expect(queue.schedule).toHaveBeenCalledTimes(1);
      expect(analytics.track).toHaveBeenCalledWith(
        { userId: '01900000-0000-7000-8000-000000000052' },
        'expression_set_enqueued',
        expect.objectContaining({ tier: 'full', expression_count: 4 }),
      );
    });

    // Mesmo seam que a #494 provou para o mini-set: sem esta cerca, `enqueueFullExpressionSets`
    // poderia silenciar ou reescrever o motivo que o REPOSITÓRIO calculou.
    it.each<FullExpressionSetSkipReason>(['no_eligible_pet', 'no_consented_source', 'daily_quota', 'already_delivered'])(
      'repassa o skipReason "%s" do repo sem reescrever', async (reason) => {
        const { svc, repo } = makeService();
        repo.fullSetJobs = [];
        repo.fullSetSkipReason = reason;

        const result = await svc.enqueueFullExpressionSets('01900000-0000-7000-8000-000000000052');

        expect(result.jobs).toHaveLength(0);
        expect(result.skipReason).toBe(reason);
      },
    );

    it('o worker pede as 4 expressões não-herói e emite analytics de conclusão com tier full', async () => {
      const { svc, repo, generator, analytics } = makeService();
      repo.fullSetJobs = [{
        id: '01900000-0000-7000-8000-000000000053', petId: '01900000-0000-7000-8000-000000000054',
        requestedBy: '01900000-0000-7000-8000-000000000055', anonSessionId: null,
        status: 'queued', style: 'pixar', mode: 'set', generationUnits: 4, budgetBucket: 'pro_full',
        inputPhotoRef: 'https://bucket/hero.png', inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
        consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
      }];
      await svc.enqueueFullExpressionSets('01900000-0000-7000-8000-000000000055');

      await svc.processNext();

      expect(generator.generate).toHaveBeenCalledWith(
        expect.objectContaining({ expressions: ['feliz', 'soninho', 'celebracao', 'atento'] }),
        expect.any(Function),
        expect.any(Function),
      );
      expect(analytics.track).toHaveBeenCalledWith(
        expect.objectContaining({ userId: '01900000-0000-7000-8000-000000000055' }),
        'expression_set_generated',
        expect.objectContaining({ tier: 'full', expression_count: 4 }),
      );
    });

    it('o teto do balde Pro chega ao repositório separado do global/regeração', async () => {
      const { svc, repo } = makeService({
        GENERATION_MODE: 'real',
        GENERATION_DAILY_PRO_FULL_LIMIT: 42,
      });

      await svc.enqueueFullExpressionSets('01900000-0000-7000-8000-000000000056');

      expect(repo.lastFullSetLimits?.proFull).toBe(42);
    });
  });

  it('enqueue autenticado aceita ausência de sessão anônima e persiste requestedBy', async () => {
    const { svc } = makeService();
    const job = await svc.enqueue({ ...req, anonSessionId: undefined }, 'local-user-id');
    expect(job.requestedBy).toBe('local-user-id');
    expect(job.anonSessionId).toBeNull();
  });

  it('enqueue sem usuário nem sessão anônima é rejeitado', async () => {
    const { svc } = makeService();
    await expect(svc.enqueue({ ...req, anonSessionId: undefined })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('processNext: queued → done com result', async () => {
    const { svc, generator, analytics, storage } = makeService();
    const job = await svc.enqueue(req);
    // Desde a #393 os bytes GRAVADOS não são os bytes enviados: a foto é normalizada e os
    // metadados descartados antes do primeiro `put`. Comparar com o upload cru cimentaria
    // justamente o comportamento que a issue removeu — então o que se afirma aqui é que o objeto
    // armazenado é uma imagem válida e SEM EXIF.
    const guardado = await storage.read(job.inputPhotoRef);
    expect(guardado.contentType).toBe('image/jpeg');
    const meta = await sharp(guardado.bytes).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.exif).toBeUndefined();
    const done = await svc.processNext();
    expect(generator.generate).toHaveBeenCalledTimes(1);
    expect(done?.status).toBe('done');
    expect(done?.result?.portraitUrl).toBe('stub://portrait/pixar/heroi.png');
    expect(analytics.track).toHaveBeenCalledWith(
      { userId: null, anonSessionId: 'session-1' },
      'generation_completed',
      expect.objectContaining({
        generation_job_id: done?.id,
        total_cost_usd: expect.any(Number),
        latency_ms: expect.any(Number),
      }),
    );
    await expect(storage.read(job.inputPhotoRef)).rejects.toThrow('storage object not found');
  });

  it('persiste os estágios reportados pelo pipeline', async () => {
    const { svc, generator, repo } = makeService();
    (generator.generate as jest.Mock).mockImplementationOnce(
      async (_input, _telemetry, onProgress: (stage: GenerationJobStage) => Promise<void>) => {
        await onProgress('reading');
        await onProgress('generating');
        await onProgress('cutting');
        return {
          portraitUrl: 'stub://portrait/pixar/heroi.png',
          schema: detectedSchema,
        };
      },
    );
    await svc.enqueue(req);

    await svc.processNext();

    expect(repo.stageUpdates).toEqual(['reading', 'generating', 'cutting']);
  });

  it('processNext: QC falha, reserva uma unidade e conclui no único retry', async () => {
    const { svc, generator, repo } = makeService();
    (generator.generate as jest.Mock)
      .mockResolvedValueOnce({ portraitUrl: 'stub://portrait/pixar/heroi.png' })
      .mockResolvedValueOnce({ portraitUrl: 'stub://portrait/pixar/heroi.png', schema: detectedSchema });
    await svc.enqueue(req);

    const done = await svc.processNext();

    expect(generator.generate).toHaveBeenCalledTimes(2);
    expect(repo.retryReservations).toEqual([1]);
    expect(done?.generationUnits).toBe(2);
    expect(done?.status).toBe('done');
  });

  it('processNext: segunda falha de QC termina failed com motivo estruturado', async () => {
    const { svc, generator, repo } = makeService();
    (generator.generate as jest.Mock).mockResolvedValue({ portraitUrl: 'stub://portrait/pixar/heroi.png' });
    await svc.enqueue(req);

    const failed = await svc.processNext();

    expect(generator.generate).toHaveBeenCalledTimes(2);
    expect(repo.retryReservations).toEqual([1]);
    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('qc_invalid_schema');
  });

  it('processNext: cap bloqueia retry antes da segunda chamada paga', async () => {
    const { svc, generator, repo } = makeService();
    repo.allowRetry = false;
    (generator.generate as jest.Mock).mockResolvedValue({ portraitUrl: 'stub://portrait/pixar/heroi.png' });
    await svc.enqueue(req);

    const failed = await svc.processNext();

    expect(generator.generate).toHaveBeenCalledTimes(1);
    expect(repo.retryReservations).toEqual([1]);
    expect(failed?.error).toBe('qc_retry_budget_exhausted');
  });

  it('processNext: retry de set reserva cinco unidades', async () => {
    const { svc, generator, repo } = makeService();
    (generator.generate as jest.Mock)
      .mockResolvedValueOnce({ portraitUrl: 'stub://portrait/pixar/heroi.png' })
      .mockResolvedValueOnce({ portraitUrl: 'stub://portrait/pixar/heroi.png', schema: detectedSchema });
    await svc.enqueue({ ...req, mode: 'set' });

    await svc.processNext();

    expect(repo.retryReservations).toEqual([5]);
  });

  it('processNext: generator falha → failed com erro', async () => {
    const { svc, generator } = makeService();
    (generator.generate as jest.Mock).mockRejectedValueOnce(new Error('boom'));
    await svc.enqueue(req);
    const r = await svc.processNext();
    expect(r?.status).toBe('failed');
    expect(r?.error).toBe('generation_failed');
    expect(r?.failureRequestId).toEqual(expect.any(String));
  });

  // A foto ruim é a falha nº1 e a única acionável pelo usuário. Se ela voltar a colapsar em
  // `generation_failed`, a tela perde a informação que decide entre "tira outra foto" e
  // "tenta de novo" (#342) — e o funil volta a errar no ponto mais caro.
  it.each([
    ['pet não identificado na imagem', 'guard_no_pet'],
    ['blurry photo, pet too small', 'guard_pet_not_identifiable'],
    ['the subject is a human', 'guard_human_subject'],
    ['multiple pets in frame', 'guard_multiple_pets'],
  ])('processNext: guard rejeita (%s) → failed com causa distinguível', async (reason, expected) => {
    const { svc, generator } = makeService();
    (generator.generate as jest.Mock).mockRejectedValueOnce(new PetNotDetectedError(reason));
    await svc.enqueue(req);

    const r = await svc.processNext();

    expect(r?.status).toBe('failed');
    expect(r?.error).toBe(expected);
    expect(isGenerationGuardErrorCode(r?.error)).toBe(true);
  });

  it('processNext: guard NÃO vaza a razão crua do provider para o wire', async () => {
    const { svc, generator } = makeService();
    const leaky = 'provider says: no pet, model=gemini-internal-xyz, trace=abc123';
    (generator.generate as jest.Mock).mockRejectedValueOnce(new PetNotDetectedError(leaky));
    await svc.enqueue(req);

    const r = await svc.processNext();

    expect(r?.error).toBe('guard_no_pet');
    expect(r?.error).not.toContain('gemini-internal-xyz');
  });

  it('não persiste output quando a conta é excluída durante o processamento', async () => {
    const { svc, generator, repo, storage } = makeService();
    repo.allowResultPersistence = false;
    const portraitUrl = await validCutoutDataUrl();
    (generator.generate as jest.Mock).mockResolvedValueOnce({
      portraitUrl,
      schema: detectedSchema,
    });
    const job = await svc.enqueue({ ...req, anonSessionId: undefined }, 'user-deleted');

    const failed = await svc.processNext();

    expect(failed?.status).toBe('failed');
    expect(failed?.error).toBe('account_deleted');
    expect(storage.get(`jobs/${job.id}/heroi.png`)).toBeUndefined();
  });

  it('processNext sem job na fila → null', async () => {
    const { svc } = makeService();
    expect(await svc.processNext()).toBeNull();
  });

  it('processNext: portraitUrl data-url é persistido no storage e vira URL do bucket', async () => {
    const { svc, generator } = makeService();
    const portraitUrl = await validCutoutDataUrl();
    (generator.generate as jest.Mock).mockResolvedValueOnce({
      portraitUrl,
      schema: detectedSchema,
    });
    await svc.enqueue(req);
    const done = await svc.processNext();
    expect(done?.result?.portraitUrl).toMatch(/^http:\/\/bucket\.local\/jobs\/.*heroi\.png$/);
  });

  it('processNext persiste as cinco imagens do set e usa herói como portraitUrl', async () => {
    const { svc, generator } = makeService();
    const expressions = ['heroi', 'feliz', 'soninho', 'celebracao', 'atento'] as const;
    const portraitUrl = await validCutoutDataUrl();
    (generator.generate as jest.Mock).mockResolvedValueOnce({
      portraitUrl,
      schema: detectedSchema,
      portraits: expressions.map((expression) => ({
        expression,
        url: portraitUrl,
      })),
    });
    await svc.enqueue({ ...req, mode: 'set' });

    const done = await svc.processNext();

    expect(done?.result?.portraits).toHaveLength(5);
    expect(done?.result?.portraits?.map(({ expression }) => expression)).toEqual(expressions);
    expect(done?.result?.portraitUrl).toBe(done?.result?.portraits?.[0]?.url);
    expect(done?.result?.portraits?.every(({ url }) => url.startsWith('http://bucket.local/jobs/'))).toBe(true);
  });

  it('enqueue rejeita photo http(s) que não pertence ao storage configurado (SSRF)', async () => {
    const { svc } = makeService();
    await expect(
      svc.enqueue({
        photo: 'http://127.0.0.1:9999/internal-secret',
        style: 'pixar',
        mode: 'single',
        anonSessionId: 'session-1',
        consent,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enqueue aceita photo http(s) que já pertence ao storage configurado', async () => {
    const { svc, storage } = makeService();
    const ownUrl = await storage.put('jobs/pre-uploaded/input', Buffer.from('AAA'), 'image/jpeg');

    const job = await svc.enqueue({
      photo: ownUrl,
      style: 'pixar',
      mode: 'single',
      anonSessionId: 'session-1',
      consent,
    });

    expect(job.status).toBe('queued');
  });

  it('enqueue persiste consentAcceptedAt/consentPolicyVersion (#116)', async () => {
    const { svc } = makeService();

    const job = await svc.enqueue(req);

    expect(job.consentAcceptedAt).toEqual(new Date(consent.acceptedAt));
    expect(job.consentPolicyVersion).toBe(consent.policyVersion);
  });

  // #392: a lifecycle rule do bucket com que o código antigo contava NÃO existe em produção
  // (medido via `gcloud storage buckets describe`), então toda falha de delete vazava a foto
  // original para sempre. Agora a falha vira intenção durável no outbox.
  describe('limpeza do input após conclusão (#392)', () => {
    it('quando o delete do input falha, agenda a ref no outbox e o job permanece done', async () => {
      const { svc, storage, storageDeletions } = makeService();
      const job = await svc.enqueue(req);
      jest.spyOn(storage, 'delete').mockRejectedValueOnce(new Error('bucket indisponível'));

      const done = await svc.processNext();

      expect(done?.status).toBe('done');
      expect(storageDeletions.schedule).toHaveBeenCalledWith(
        [job.inputPhotoRef],
        'generation_input_consumed',
      );
    });

    it('quando o delete do input tem sucesso, não usa o outbox', async () => {
      const { svc, storageDeletions } = makeService();
      await svc.enqueue(req);

      const done = await svc.processNext();

      expect(done?.status).toBe('done');
      expect(storageDeletions.schedule).not.toHaveBeenCalled();
    });

    it('quando o delete falha E o agendamento no outbox também falha, o job concluído sobrevive', async () => {
      const { svc, storage, storageDeletions } = makeService();
      await svc.enqueue(req);
      jest.spyOn(storage, 'delete').mockRejectedValueOnce(new Error('bucket indisponível'));
      (storageDeletions.schedule as jest.Mock).mockRejectedValueOnce(new Error('outbox indisponível'));

      const done = await svc.processNext();

      expect(done?.status).toBe('done');
    });

    it('ref que não é o input deste job não é apagada nem agendada no outbox', async () => {
      // Cerca já coberta por "preserva o cartoon reutilizado como input de mini-set" (delete
      // direto); aqui só confirma que a mesma cerca vale para o caminho novo do outbox.
      const { svc, repo, storage, storageDeletions } = makeService();
      const sourceRef = await storage.put('jobs/source/heroi.png', Buffer.from('cartoon'), 'image/png');
      repo.signupJobs = [{
        id: '01900000-0000-7000-8000-000000000013', petId: '01900000-0000-7000-8000-000000000023',
        requestedBy: '01900000-0000-7000-8000-000000000033', anonSessionId: null,
        status: 'queued', style: 'pixar', mode: 'set', generationUnits: 3, budgetBucket: 'regeneration',
        inputPhotoRef: sourceRef, inputDiscardedAt: null, appInstanceId: null, result: null, error: null, failureRequestId: null, stage: null, totalCostUsd: '0',
        consentAcceptedAt: new Date(), consentPolicyVersion: 'v1', createdAt: new Date(), updatedAt: new Date(),
      }];
      await svc.enqueueSignupMiniSets('01900000-0000-7000-8000-000000000033');
      jest.spyOn(storage, 'delete');

      await svc.processNext();

      expect(storage.delete).not.toHaveBeenCalled();
      expect(storageDeletions.schedule).not.toHaveBeenCalled();
    });
  });
});

// #506: sem Cloud Tasks (#509), o poll (`getView`) é o ÚNICO ponto que já roda sem intervalo
// enquanto o tutor espera — então é ele que detecta um job `processing` morto e o fecha como
// `failed`, em vez de deixá-lo girar pra sempre. Estas cercas provam a DECISÃO (quando cruza o
// teto) e a guarda (quando outra escrita já resolveu o job), não o SQL — isso já está coberto em
// `generation.repository.spec.ts`.
describe('job travado vira failed no poll (#506)', () => {
  function jobProcessandoHa(ms: number): Partial<GenerationJobRow> {
    return { status: 'processing', updatedAt: new Date(Date.now() - ms) };
  }

  it('job processing DENTRO do teto continua processing — poll normal não mexe em nada', async () => {
    const { svc, repo, analytics } = makeService({ GENERATION_STALL_TIMEOUT_MS: 10_000 });
    const job = await svc.enqueue(req);
    await repo.update(job.id, jobProcessandoHa(1_000));

    const view = await svc.getView(job.id);

    expect(view?.status).toBe('processing');
    expect(repo.markStalledCalls).toHaveLength(0);
    expect(analytics.track).not.toHaveBeenCalledWith(
      expect.anything(), 'generation_failed', expect.objectContaining({ reason: 'generation_stalled' }),
    );
  });

  it('job processing ALÉM do teto vira failed com generation_stalled — é o que libera o retry no app', async () => {
    const { svc, repo, analytics } = makeService({ GENERATION_STALL_TIMEOUT_MS: 10_000 });
    const job = await svc.enqueue(req);
    await repo.update(job.id, jobProcessandoHa(10_001));

    const view = await svc.getView(job.id);

    expect(view?.status).toBe('failed');
    expect(view?.error).toBe('generation_stalled');
    expect(repo.markStalledCalls).toEqual([job.id]);
    // O app trata QUALQUER `error` fora dos códigos de guard como o balde `job-pipeline`
    // (retry + retake) — não precisou de copy nova, mas o evento de analytics precisa continuar
    // saindo com o MESMO nome (`generation_failed`) que todo dashboard de funil já espera.
    expect(analytics.track).toHaveBeenCalledWith(
      // `null`, não `undefined`: é o valor que `enqueue` grava em `requested_by` pra um job
      // anônimo (`requestedBy ?? null`), e `healIfStalled` lê o CAMPO PERSISTIDO, não o parâmetro
      // solto que `enqueue` recebeu — mesma convenção de `job.requestedBy` em `processNext`.
      { userId: null, anonSessionId: 'session-1' },
      'generation_failed',
      expect.objectContaining({ generation_job_id: job.id, reason: 'generation_stalled' }),
    );
  });

  it('bem dentro do teto continua processing; exatamente NO teto já está travado — o corte é >=', async () => {
    // Margem generosa (5s) pro "dentro do teto", de propósito: comparar contra o mesmo `Date.now()`
    // que o teste usa pra montar a fixture deixaria o caso "quase no limite" flaky sob CI lento —
    // o que importa aqui é a direção da comparação (`>=`), não cravar o milissegundo exato.
    const { svc, repo } = makeService({ GENERATION_STALL_TIMEOUT_MS: 10_000 });
    const dentroDoTeto = await svc.enqueue(req);
    await repo.update(dentroDoTeto.id, jobProcessandoHa(5_000));
    const noTeto = await svc.enqueue({ ...req, anonSessionId: 'session-2' });
    await repo.update(noTeto.id, jobProcessandoHa(10_000));

    expect((await svc.getView(dentroDoTeto.id))?.status).toBe('processing');
    expect((await svc.getView(noTeto.id))?.status).toBe('failed');
  });

  it('job done ou queued nunca é tocado, mesmo muito parado — só processing pode estar morto', async () => {
    const { svc, repo } = makeService({ GENERATION_STALL_TIMEOUT_MS: 1 });
    const job = await svc.enqueue(req);
    await repo.update(job.id, { status: 'queued', updatedAt: new Date(Date.now() - 999_999) });

    const view = await svc.getView(job.id);

    expect(view?.status).toBe('queued');
    expect(repo.markStalledCalls).toHaveLength(0);
  });

  it('corrida perdida: o processor real já tinha terminado — o poll devolve o job SEM sobrescrever', async () => {
    // `markStalledAsFailed` devolvendo null (guarda condicional do repo, ver
    // `generation.repository.spec.ts`) é o sinal de que a escrita foi no-op. `healIfStalled` tem
    // que degradar pro job como leu, e NUNCA inventar um `failed` que o banco não gravou.
    const { svc, repo, analytics } = makeService({ GENERATION_STALL_TIMEOUT_MS: 10_000 });
    const job = await svc.enqueue(req);
    await repo.update(job.id, jobProcessandoHa(10_001));
    repo.allowMarkStalled = false;

    const view = await svc.getView(job.id);

    expect(view?.status).toBe('processing');
    expect(analytics.track).not.toHaveBeenCalledWith(
      expect.anything(), 'generation_failed', expect.objectContaining({ reason: 'generation_stalled' }),
    );
  });

  it('default do env: sem configurar nada, o teto é o `DEFAULT_GENERATION_STALL_TIMEOUT_MS`', async () => {
    const { svc, repo } = makeService(); // sem GENERATION_STALL_TIMEOUT_MS
    const job = await svc.enqueue(req);
    // Bem abaixo do default (10min): não pode travar mesmo sem configuração nenhuma.
    await repo.update(job.id, jobProcessandoHa(5_000));

    const view = await svc.getView(job.id);

    expect(view?.status).toBe('processing');
  });
});

describe('cota global e modo de geração (#126)', () => {
  /**
   * O cap global existe para proteger DINHEIRO. Em `stub` não há provider nem centavo em risco,
   * mas o contador subia igual: depois de 25 execuções o ambiente de teste ficava morto até o dia
   * virar em UTC. Isso cobrava o preço da proteção exatamente onde ela não protege nada.
   */
  it('em stub o teto global não limita — o funil segue exercitável', async () => {
    const { svc, repo } = makeService({ GENERATION_MODE: 'stub', GENERATION_DAILY_GLOBAL_LIMIT: 1 });
    await svc.enqueue(req);
    await svc.enqueue({ ...req, anonSessionId: 'session-2' });

    expect(repo.lastLimits?.global).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('em real o teto global configurado é respeitado', async () => {
    const { svc, repo } = makeService({ GENERATION_MODE: 'real', GENERATION_DAILY_GLOBAL_LIMIT: 7 });
    await svc.enqueue(req);

    expect(repo.lastLimits?.global).toBe(7);
  });

  it('o teto de regeração continua valendo mesmo em stub', async () => {
    const { svc, repo } = makeService({
      GENERATION_MODE: 'stub',
      GENERATION_DAILY_REGENERATION_LIMIT: 4,
    });
    await svc.enqueue(req);

    expect(repo.lastLimits?.regeneration).toBe(4);
  });

  it('a janela da campanha chega ao repositório: teto elevado E contagem adiantada (#399)', async () => {
    // Sem este teste, todo o resto do spec continua exercitando o mundo pré-#399: o duplo devolve
    // sempre "sem campanha", e nada provaria que a alavanca atravessa o serviço até a admissão.
    const { svc, repo, campaigns } = makeService({ GENERATION_MODE: 'real', GENERATION_DAILY_GLOBAL_LIMIT: 7 });
    const countsFrom = new Date();
    countsFrom.setUTCHours(12, 0, 0, 0);
    (campaigns.resolve as unknown as jest.Mock).mockImplementation(async (limits: GenerationBudgetLimits) => ({
      limits: { ...limits, global: 200 },
      since: countsFrom,
      campaign: null,
    }));

    await svc.enqueue(req);

    expect(repo.lastLimits?.global).toBe(200);
    expect(repo.lastWindowSince).toBe(countsFrom);
  });
});

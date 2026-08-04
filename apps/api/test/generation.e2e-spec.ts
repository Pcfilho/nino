import 'reflect-metadata';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';
import type { GenerationRepository } from '../src/modules/generation/generation.repository';
import type { PromptRegistryService } from '../src/modules/generation/prompt-registry.service';
import { genId } from '@nino/shared';
import { CHAT_PROVIDER } from '../src/modules/chat/chat-provider.port';

// Início da janela de contagem diária que os testes de cota exercitam (#399): 00:00 UTC, igual
// ao que o repositório calculava internamente antes de `since` virar parâmetro explícito.
function startOfUtcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

// O guard é sobrescrito neste e2e (a verificação Firebase tem unit tests próprios). Evita que o
// Jest CJS carregue a cadeia ESM de `jose` usada internamente pelo firebase-admin.
jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(async (token: string) => {
    const clerkUserByToken: Record<string, string> = {
      'e2e-other': 'user_test_other',
      'e2e-attacker': 'user_test_attacker',
    };
    return { sub: clerkUserByToken[token] ?? 'user_test_pet_profile' };
  }),
}));

// AppModule é importado DINAMICAMENTE no beforeAll (depois de setar DATABASE_URL). O import
// estático avaliaria `ConfigModule.forRoot()` na carga do arquivo — antes do container subir —
// e o env cairia no default (localhost:5432). Local: testcontainers + colima precisa de
// `DOCKER_HOST` + `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE`; no CI (ubuntu) o socket é o default.

// e2e real (eixo 11): Postgres EFÊMERO via testcontainers (sem compose, sem estado compartilhado).
// LLM stubado (GENERATION_MODE=stub) — IA real só vive no eval. Exercita api↔Postgres de ponta a ponta.
describe('Generation (e2e — testcontainers Postgres)', () => {
  const userId = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
  const otherUserId = '018f47e2-7d9a-7f21-a506-4b6be6f27abd';
  let petId: string;
  let container: StartedPostgreSqlContainer;
  let app: INestApplication;
  let databaseUrl: string;
  let generatedJobId: string;
  let authenticatedSetJobId: string;
  let generatedSetJobId: string;
  let generationRepo: GenerationRepository;
  let promptRegistry: PromptRegistryService;
  let petHealthExportNow = new Date('2026-07-20T12:00:00.000Z');
  const drPetInputCostUsdPerMillion = 0.5;
  const drPetOutputCostUsdPerMillion = 3;
  const expectedChatCostUsd = (
    (120 * drPetInputCostUsdPerMillion + 40 * drPetOutputCostUsdPerMillion) / 1_000_000
  ).toFixed(6);
  const chatComplete = jest.fn(async () => ({
    content: 'Orientação baseada nos registros.', modelId: 'anthropic-e2e',
    usage: { inputTokens: 120, outputTokens: 40, thinkingTokens: 0, cachedTokens: 0 },
  }));

  beforeAll(async () => {
    try {
      container = await new PostgreSqlContainer('postgres:17-alpine')
        .withDatabase('nino')
        .withUsername('nino')
        .withPassword('nino')
        .start();

      const url = container.getConnectionUri();
      databaseUrl = url;

      // Migrations drizzle contra o container ANTES de subir o Nest (mesma pasta usada em prod).
      const migrationPool = new Pool({ connectionString: url });
      await migrate(drizzle(migrationPool), {
        migrationsFolder: join(__dirname, '..', 'drizzle'),
      });
      await migrationPool.query(
        'INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)',
        [userId, 'user_test_pet_profile', 'pet-profile@example.com']
      );
      await migrationPool.query(
        'INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)',
        [otherUserId, 'user_test_other', 'other@example.com']
      );
      await migrationPool.end();

      // env lido pelo ConfigModule QUANDO o AppModule for avaliado → setar ANTES do import dinâmico.
      // NODE_ENV=production: sem transport pino-pretty (worker thread do thread-stream não resolve
      // bem sob jest/ts-jest e trava o app.init no CI). e2e não precisa de log bonito.
      process.env.DATABASE_URL = url;
      process.env.NODE_ENV = 'production';
      process.env.GENERATION_MODE = 'stub';
      process.env.APP_CHECK_ENABLED = 'true';
      // App Check é mockado/bypassado no teste; a env continua validando o par obrigatório
      // (APP_CHECK_ENABLED=true exige projeto Firebase), mesmo padrão do CLERK_JWT_KEY abaixo.
      process.env.FIREBASE_PROJECT_ID = 'e2e-firebase-project-placeholder';
      process.env.GENERATION_DAILY_SESSION_LIMIT = '1';
      process.env.GENERATION_DAILY_GLOBAL_LIMIT = '11';
      process.env.GENERATION_DAILY_ACQUISITION_RESERVE = '1';
      process.env.GENERATION_DAILY_REGENERATION_LIMIT = '10';
      process.env.DRPET_DAILY_MESSAGE_LIMIT_FREE = '1';
      process.env.DRPET_DAILY_MESSAGE_LIMIT_PRO = '2';
      process.env.DRPET_DAILY_GLOBAL_LIMIT = '1';
      // Custo é contrato deste e2e: fixar os preços evita que uma troca de default/modelo
      // envelheça a asserção sem alterar o comportamento que o teste exerce.
      process.env.DRPET_INPUT_COST_USD_PER_MILLION = String(drPetInputCostUsdPerMillion);
      process.env.DRPET_OUTPUT_COST_USD_PER_MILLION = String(drPetOutputCostUsdPerMillion);
      // Diferente do default da geração (3): o header da rota de chat prova que o bucket
      // nomeado `drpet` é independente e lê este knob.
      process.env.DRPET_THROTTLE_LIMIT = '7';
      // JWT é mockado no topo; a env continua validando o requisito seguro de produção.
      process.env.CLERK_JWT_KEY = 'e2e-public-key-placeholder';

      const { AppModule } = await import('../src/app.module');
      const { AppCheckGuard } = await import('../src/modules/generation/app-check.guard');
      const { PET_HEALTH_EXPORT_CLOCK } = await import(
        '../src/modules/pet-health-export/pet-health-export.service'
      );
      const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
        .overrideGuard(AppCheckGuard)
        .useValue({ canActivate: () => true })
        .overrideProvider(CHAT_PROVIDER)
        .useValue({ complete: chatComplete })
        .overrideProvider(PET_HEALTH_EXPORT_CLOCK)
        .useValue(() => petHealthExportNow)
        .compile();

      app = moduleRef.createNestApplication();
      await app.init();
      const { GenerationRepository } = await import('../src/modules/generation/generation.repository');
      generationRepo = app.get(GenerationRepository);
      const { PromptRegistryService } = await import('../src/modules/generation/prompt-registry.service');
      promptRegistry = app.get(PromptRegistryService);
    } catch (err) {
      // jest às vezes renderiza erro de beforeAll vazio → logar cru pra diagnóstico no CI.
      console.error('[e2e beforeAll] falhou:', err);
      throw err;
    }
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await container?.stop();
  });

  it('GET /health → 200 ok', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('GET /health/db → 200 (Postgres real alcançável)', async () => {
    const res = await request(app.getHttpServer()).get('/health/db').expect(200);
    expect(res.body.db?.ok).toBe(1);
  });

  it('separa aquisição de regeração e devolve 429 específico sem sacrificar sessão nova', async () => {
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const ids: string[] = [];
    const row = (anonSessionId: string) => {
      const id = genId();
      ids.push(id);
      return {
        id, status: 'done', style: 'pixar', mode: 'single' as const,
        generationUnits: 1, inputPhotoRef: 'memory://input', petId: null,
        requestedBy: null, anonSessionId, consentAcceptedAt: new Date(),
        consentPolicyVersion: 'e2e-budget-v1',
      };
    };

    try {
      // Rollout: jobs do dia anteriores à migration ficam NULL e contam como regeração
      // conservadoramente, para nunca furar a reserva de aquisição.
      await generationRepo.create(row('budget-legacy'));
      await expect(
        generationRepo.createWithinDailyLimits(row('budget-legacy'), 10, {
          limits: { global: 10, acquisitionReserve: 9, regeneration: 1 },
          since: startOfUtcDay(),
        }),
      ).rejects.toMatchObject({
        response: { code: 'generation_regeneration_quota_exhausted' },
      });

      const window = {
        limits: { global: 10, acquisitionReserve: 8, regeneration: 2 },
        since: startOfUtcDay(),
      };
      await generationRepo.createWithinDailyLimits(row('budget-existing'), 10, window);
      await generationRepo.createWithinDailyLimits(row('budget-existing'), 10, window);
      await expect(
        generationRepo.createWithinDailyLimits(row('budget-existing'), 10, window),
      ).rejects.toMatchObject({
        response: {
          code: 'generation_regeneration_quota_exhausted',
          bucket: 'regeneration',
        },
      });

      await expect(
        generationRepo.createWithinDailyLimits(row('budget-new'), 10, window),
      ).resolves.toBeUndefined();
    } finally {
      await pool.query('DELETE FROM generation_jobs WHERE id = ANY($1::uuid[])', [ids]);
      await pool.end();
    }
  });

  it('serializa admissões concorrentes sem atravessar teto global nem reserva', async () => {
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const ids: string[] = [];
    const row = (anonSessionId: string) => {
      const id = genId();
      ids.push(id);
      return {
        id, status: 'done', style: 'pixar', mode: 'single' as const,
        generationUnits: 1, inputPhotoRef: 'memory://input', petId: null,
        requestedBy: null, anonSessionId, consentAcceptedAt: new Date(),
        consentPolicyVersion: 'e2e-budget-concurrency-v1',
      };
    };

    try {
      await generationRepo.create(row('concurrent-regen-a'));
      await generationRepo.create(row('concurrent-regen-b'));
      const beforeRegen = await pool.query<{ global_units: string; regeneration_units: string }>(`
        SELECT
          coalesce(sum(generation_units), 0)::text AS global_units,
          coalesce(sum(generation_units) FILTER (
            WHERE budget_bucket = 'regeneration' OR budget_bucket IS NULL
          ), 0)::text AS regeneration_units
        FROM generation_jobs WHERE created_at >= date_trunc('day', now())
      `);
      const currentGlobal = Number(beforeRegen.rows[0]!.global_units);
      const currentRegeneration = Number(beforeRegen.rows[0]!.regeneration_units);
      const regenerationRace = await Promise.allSettled([
        generationRepo.createWithinDailyLimits(row('concurrent-regen-a'), 10, {
          limits: {
            global: currentGlobal + 100,
            acquisitionReserve: 1,
            regeneration: currentRegeneration + 1,
          },
          since: startOfUtcDay(),
        }),
        generationRepo.createWithinDailyLimits(row('concurrent-regen-b'), 10, {
          limits: {
            global: currentGlobal + 100,
            acquisitionReserve: 1,
            regeneration: currentRegeneration + 1,
          },
          since: startOfUtcDay(),
        }),
      ]);
      expect(regenerationRace.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(regenerationRace.filter((result) => result.status === 'rejected')).toHaveLength(1);

      const afterRegen = await pool.query<{ global_units: string }>(`
        SELECT coalesce(sum(generation_units), 0)::text AS global_units
        FROM generation_jobs WHERE created_at >= date_trunc('day', now())
      `);
      const acquisitionRace = await Promise.allSettled([
        generationRepo.createWithinDailyLimits(row('concurrent-acquisition-a'), 10, {
          limits: {
            global: Number(afterRegen.rows[0]!.global_units) + 1,
            acquisitionReserve: 1,
            regeneration: 1,
          },
          since: startOfUtcDay(),
        }),
        generationRepo.createWithinDailyLimits(row('concurrent-acquisition-b'), 10, {
          limits: {
            global: Number(afterRegen.rows[0]!.global_units) + 1,
            acquisitionReserve: 1,
            regeneration: 1,
          },
          since: startOfUtcDay(),
        }),
      ]);
      expect(acquisitionRace.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
      expect(acquisitionRace.filter((result) => result.status === 'rejected')).toHaveLength(1);
    } finally {
      await pool.query('DELETE FROM generation_jobs WHERE id = ANY($1::uuid[])', [ids]);
      await pool.end();
    }
  });

  it('classifica a transição anônimo para autenticado como regeração', async () => {
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const ids: string[] = [];
    const row = (anonSessionId: string, requestedBy: string | null) => {
      const id = genId();
      ids.push(id);
      return {
        id, status: 'done', style: 'pixar', mode: 'single' as const,
        generationUnits: 1, inputPhotoRef: 'memory://input', petId: null,
        requestedBy, anonSessionId, consentAcceptedAt: new Date(),
        consentPolicyVersion: 'e2e-authenticated-budget-v1',
      };
    };
    const window = {
      limits: { global: 100, acquisitionReserve: 99, regeneration: 1 },
      since: startOfUtcDay(),
    };

    try {
      await generationRepo.createWithinDailyLimits(row('aha-session', null), 10, window);
      const converted = row('aha-session', userId);
      await generationRepo.createWithinDailyLimits(converted, 10, window);
      await expect(pool.query<{ budget_bucket: string }>(
        'SELECT budget_bucket FROM generation_jobs WHERE id = $1',
        [converted.id],
      )).resolves.toMatchObject({ rows: [{ budget_bucket: 'regeneration' }] });

      // Rotacionar o anonSessionId após autenticar não volta ao balde de aquisição.
      await expect(
        generationRepo.createWithinDailyLimits(row('rotating-anon', userId), 10, window),
      ).rejects.toMatchObject({
        response: { code: 'generation_regeneration_quota_exhausted' },
      });
    } finally {
      await pool.query('DELETE FROM generation_jobs WHERE id = ANY($1::uuid[])', [ids]);
      await pool.end();
    }
  });

  it('registry usa fallback, resolve versão ativa e impede duas ativas por chave', async () => {
    await expect(promptRegistry.resolve('vision')).resolves.toMatchObject({
      version: 'vision-pet-identity-v7',
      source: 'embedded',
    });

    const pool = new Pool({ connectionString: databaseUrl });
    await pool.query(
      'INSERT INTO system_prompts (id, key, version, content, is_active) VALUES ($1, $2, $3, $4, true)',
      [genId(), 'vision', 'vision-db-e2e', 'prompt ativo do e2e'],
    );
    await expect(promptRegistry.resolve('vision')).resolves.toMatchObject({
      version: 'vision-db-e2e',
      content: 'prompt ativo do e2e',
      source: 'database',
    });
    await expect(pool.query(
      'INSERT INTO system_prompts (id, key, version, content, is_active) VALUES ($1, $2, $3, $4, true)',
      [genId(), 'vision', 'vision-db-e2e-2', 'segunda ativa'],
    )).rejects.toMatchObject({ code: '23505' });
    await pool.end();
  });

  it('rota protegida sem identidade → 401', async () => {
    await request(app.getHttpServer()).get('/pets').expect(401);
  });

  it('POST /generation enfileira (202) e o processor stub leva o job a done', async () => {
    const enqueue = await request(app.getHttpServer())
      .post('/generation')
      // Produção não permite bypass; este e2e foca banco/fila, então sobrescreve o guard no módulo.
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        style: 'pixar',
        anonSessionId: 'e2e-session',
        consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
      })
      .expect(202);

    expect(enqueue.body.status).toBe('queued');
    const jobId: string = enqueue.body.jobId;
    generatedJobId = jobId;
    expect(jobId).toBeTruthy();

    // Processor in-process (setImmediate) → poll até terminal.
    let status = 'queued';
    let portraitUrl: string | null = null;
    for (let i = 0; i < 50 && status === 'queued'; i++) {
      const poll = await request(app.getHttpServer()).get(`/generation/${jobId}`).expect(200);
      status = poll.body.status;
      portraitUrl = poll.body.portraitUrl;
      if (status !== 'queued') break;
      await sleep(100);
    }

    expect(status).toBe('done');
    expect(portraitUrl).toContain('stub://portrait/');
  });

  it('POST /generation autenticado dispensa anonSessionId e persiste requested_by', async () => {
    const enqueue = await request(app.getHttpServer())
      .post('/generation')
      .set('Authorization', 'Bearer e2e-user')
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        style: 'pixar',
        mode: 'set',
        consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
      })
      .expect(202);
    authenticatedSetJobId = enqueue.body.jobId as string;

    const pool = new Pool({ connectionString: databaseUrl });
    const persisted = await pool.query(
      'SELECT requested_by, anon_session_id FROM generation_jobs WHERE id = $1',
      [enqueue.body.jobId],
    );
    await pool.end();
    expect(persisted.rows).toEqual([{ requested_by: userId, anon_session_id: null }]);
  });

  it('ratings do set autenticado usam requested_by sem anonSessionId', async () => {
    await request(app.getHttpServer())
      .post(`/generation/${authenticatedSetJobId}/rating`)
      .set('Authorization', 'Bearer e2e-other')
      .send({ expression: 'heroi', verdict: 'legal', tags: [] })
      .expect(404);

    await request(app.getHttpServer())
      .post(`/generation/${authenticatedSetJobId}/rating`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ expression: 'heroi', verdict: 'legal', tags: [] })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/generation/${authenticatedSetJobId}/set-rating`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ samePet: true })
      .expect(201);

    const pool = new Pool({ connectionString: databaseUrl });
    const persisted = await pool.query(
      `SELECT gr.anon_session_id AS image_session, gsr.anon_session_id AS set_session
       FROM generation_ratings gr
       JOIN generation_set_ratings gsr ON gsr.job_id = gr.job_id
       WHERE gr.job_id = $1`,
      [authenticatedSetJobId],
    );
    await pool.end();
    expect(persisted.rows).toEqual([{ image_session: null, set_session: null }]);
  });

  it('POST /generation/:id/rating persiste rating somente para a sessão dona', async () => {
    await request(app.getHttpServer())
      .post(`/generation/${generatedJobId}/rating`)
      .send({ anonSessionId: 'outra-session', expression: 'heroi', verdict: 'legal', tags: [] })
      .expect(404);

    const expressions = ['heroi', 'feliz', 'soninho', 'celebracao', 'atento'];
    const ratingStatuses = await Promise.all(
      expressions.map(async (expression) => {
        const ratingRequest = request(app.getHttpServer())
          .post(`/generation/${generatedJobId}/rating`);
        if (expression === 'heroi') ratingRequest.set('Authorization', 'Bearer e2e-user');
        return ratingRequest
          .send({ anonSessionId: 'e2e-session', expression, verdict: 'legal', tags: [] })
          .then(({ status }) => status);
      }),
    );
    expect(ratingStatuses).toEqual([201, 201, 201, 201, 201]);

    const pool = new Pool({ connectionString: container.getConnectionUri() });
    await generationRepo.recordStage({
      id: genId(),
      jobId: generatedJobId,
      stage: 'image',
      modelId: 'test-model',
      promptVersion: 'test-v1',
      costUsd: '0.134000',
      costKind: 'estimated',
      pricingVersion: 'test',
      attemptCount: 1,
      latencyMs: 250,
      status: 'succeeded',
    });
    const result = await pool.query(
      `SELECT gr.verdict, gj.total_cost_usd::text
       FROM generation_jobs gj JOIN generation_ratings gr ON gr.job_id = gj.id
       WHERE gj.id = $1`,
      [generatedJobId],
    );
    await pool.end();
    expect(result.rows).toHaveLength(5);
    expect(result.rows[0]).toEqual({ verdict: 'legal', total_cost_usd: '0.134000' });
    await expect(generationRepo.experimentSummary()).resolves.toEqual({
      averageCostUsd: 0.134,
      likenessPassRate: 1,
    });
  });

  it('mode=set consome 5 unidades, persiste e retorna as cinco expressões', async () => {
    const enqueue = await request(app.getHttpServer())
      .post('/generation')
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        style: 'pixar',
        mode: 'set',
        anonSessionId: 'e2e-set-session',
        consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
      })
      .expect(202);
    generatedSetJobId = enqueue.body.jobId as string;

    let body: Record<string, unknown> = {};
    for (let i = 0; i < 50; i++) {
      body = (await request(app.getHttpServer())
        .get(`/generation/${generatedSetJobId}`)
        .expect(200)).body as Record<string, unknown>;
      if (body.status === 'done') break;
      await sleep(100);
    }

    expect(body.status).toBe('done');
    expect(body.portraitUrl).toBe((body.portraits as Array<{ url: string }>)[0]?.url);
    expect((body.portraits as Array<{ expression: string }>).map(({ expression }) => expression))
      .toEqual(['heroi', 'feliz', 'soninho', 'celebracao', 'atento']);

    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const persisted = await pool.query(
      'SELECT mode, generation_units FROM generation_jobs WHERE id = $1',
      [generatedSetJobId],
    );
    await pool.end();
    expect(persisted.rows).toEqual([{ mode: 'set', generation_units: 5 }]);
  });

  it('POST /generation/:id/set-rating valida sessão e persiste idempotente', async () => {
    await request(app.getHttpServer())
      .post(`/generation/${generatedSetJobId}/set-rating`)
      .send({ anonSessionId: 'wrong-session', samePet: true })
      .expect(404);
    await request(app.getHttpServer())
      .post(`/generation/${generatedSetJobId}/set-rating`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ anonSessionId: 'e2e-set-session', samePet: true })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/generation/${generatedSetJobId}/set-rating`)
      .send({ anonSessionId: 'e2e-set-session', samePet: false })
      .expect(201);

    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const persisted = await pool.query(
      'SELECT same_pet FROM generation_set_ratings WHERE job_id = $1',
      [generatedSetJobId],
    );
    await pool.end();
    expect(persisted.rows).toEqual([{ same_pet: false }]);
  });

  it('reserva retry de set sob o cap e não incrementa quando o teto seria excedido', async () => {
    const pool = new Pool({ connectionString: container.getConnectionUri() });
    const usage = await pool.query<{ global_units: string; bucket_units: string; budget_bucket: 'acquisition' | 'regeneration' }>(`
      SELECT
        (SELECT coalesce(sum(generation_units), 0)::text FROM generation_jobs
          WHERE created_at >= date_trunc('day', now())) AS global_units,
        (SELECT coalesce(sum(generation_units), 0)::text FROM generation_jobs
          WHERE created_at >= date_trunc('day', now()) AND budget_bucket = j.budget_bucket) AS bucket_units,
        j.budget_bucket
      FROM generation_jobs j WHERE j.id = $1
    `, [generatedSetJobId]);
    const current = usage.rows[0]!;
    const window = {
      limits: {
        global: Number(current.global_units) + 5,
        acquisitionReserve: 1,
        regeneration: Number.MAX_SAFE_INTEGER,
        [current.budget_bucket]: Number(current.bucket_units) + 5,
      },
      since: startOfUtcDay(),
    };

    await expect(generationRepo.reserveRetryUnits(generatedSetJobId, 5, window)).resolves.toBe(true);
    await expect(generationRepo.reserveRetryUnits(generatedSetJobId, 1, window)).resolves.toBe(false);

    const persisted = await pool.query(
      'SELECT generation_units FROM generation_jobs WHERE id = $1',
      [generatedSetJobId],
    );
    await pool.end();
    expect(persisted.rows).toEqual([{ generation_units: 10 }]);
  });

  it('POST /generation respeita quota diária por anonSessionId', async () => {
    await request(app.getHttpServer())
      .post('/generation')
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        style: 'pixar',
        anonSessionId: 'e2e-session',
        consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
      })
      .expect(429);
  });

  it('cap global pondera set como cinco unidades', async () => {
    await request(app.getHttpServer())
      .post('/generation')
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        style: 'pixar',
        anonSessionId: 'fresh-session',
        consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
      })
      .expect(429);
  });

  it('GET /generation/:id inexistente → 404', async () => {
    await request(app.getHttpServer())
      .get('/generation/00000000-0000-0000-0000-000000000000')
      .expect(404);
  });

  it('CRUD /pets persiste perfil e restringe acesso por membership', async () => {
    const created = await request(app.getHttpServer())
      .post('/pets')
      .set('Authorization', 'Bearer e2e-user')
      .send({
        name: 'Nina',
        species: 'cat',
        breed: 'SRD',
        birthdate: '2022-07-19',
        birthdateIsEstimated: true,
      })
      .expect(201);

    expect(created.body).toMatchObject({ name: 'Nina', species: 'cat' });
    petId = created.body.id as string;

    const list = await request(app.getHttpServer())
      .get('/pets')
      .set('Authorization', 'Bearer e2e-user')
      .expect(200);
    expect(list.body).toHaveLength(1);

    await request(app.getHttpServer())
      .patch(`/pets/${petId}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ name: 'Nina Maria' })
      .expect(200)
      .expect(({ body }) => expect(body.name).toBe('Nina Maria'));

    await request(app.getHttpServer())
      .get(`/pets/${petId}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
  });

  it('link público expirado deixa de resolver pelo filtro SQL', async () => {
    petHealthExportNow = new Date('2026-07-20T12:00:00.000Z');
    const link = await request(app.getHttpServer())
      .post(`/pets/${petId}/health-export`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ expiresInDays: 1 })
      .expect(201);
    const path = new URL(link.body.publicUrl as string).pathname;

    await request(app.getHttpServer()).get(path).expect(200);
    petHealthExportNow = new Date('2026-07-21T12:00:00.000Z');
    await request(app.getHttpServer()).get(path).expect(404);
  });

  it('link público revogado deixa de resolver pelo filtro SQL', async () => {
    petHealthExportNow = new Date('2026-07-20T12:00:00.000Z');
    const link = await request(app.getHttpServer())
      .post(`/pets/${petId}/health-export`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ expiresInDays: 7 })
      .expect(201);
    const path = new URL(link.body.publicUrl as string).pathname;

    await request(app.getHttpServer()).get(path).expect(200);
    await request(app.getHttpServer())
      .delete(`/pets/${petId}/health-export/${link.body.id as string}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);
    await request(app.getHttpServer()).get(path).expect(404);
  });

  it('mini-set signup usa Postgres real: deduplica e respeita caps diário/global', async () => {
    const pool = new Pool({ connectionString: databaseUrl });
    const fixturePetIds: string[] = [];
    const makeEligiblePet = async (suffix: string) => {
      const id = genId();
      const avatar = `memory://hero-${suffix}.png`;
      await pool.query('INSERT INTO pets (id, name, species, avatar_uri) VALUES ($1, $2, \'cat\', $3)', [
        id, `Mini ${suffix}`, avatar,
      ]);
      await pool.query('INSERT INTO pet_members (pet_id, user_id) VALUES ($1, $2)', [id, userId]);
      await pool.query(
        `INSERT INTO generation_jobs
           (id, status, style, mode, generation_units, input_photo_ref, pet_id, requested_by, consent_accepted_at, consent_policy_version)
         VALUES ($1, 'done', 'pixar', 'single', 1, $2, $3, $4, now(), 'e2e')`,
        [genId(), avatar, id, userId],
      );
      fixturePetIds.push(id);
      return id;
    };
    try {
      const dedupPet = await makeEligiblePet('dedup');
      const openWindow = {
        limits: { global: 10_000, acquisitionReserve: 1, regeneration: 9_999 },
        since: startOfUtcDay(),
      };
      const first = await generationRepo.createSignupMiniSetsWithinDailyLimits(userId, 50, openWindow);
      const second = await generationRepo.createSignupMiniSetsWithinDailyLimits(userId, 50, openWindow);
      expect(first.jobs.filter((job) => job.petId === dedupPet)).toHaveLength(1);
      expect(first.skipReason).toBeNull();
      expect(second.jobs.filter((job) => job.petId === dedupPet)).toHaveLength(0);
      // #494: o zero da SEGUNDA chamada não é "tenta depois" — este pet já tem um set (o da
      // primeira chamada). Postgres real, não fake: prova que o `existing` do laço (mode='set',
      // generationUnits=3) bate na dedupe de verdade, não só na simulação em memória do repo spec.
      expect(second.skipReason).toBe('already_delivered');

      const capPet = await makeEligiblePet('global-cap');
      const total = await pool.query<{ units: string }>(
        "SELECT coalesce(sum(generation_units), 0)::text AS units FROM generation_jobs WHERE created_at >= date_trunc('day', now())",
      );
      const before = Number(total.rows[0]?.units ?? 0);
      const capped = await generationRepo.createSignupMiniSetsWithinDailyLimits(userId, 50, {
        ...openWindow, limits: { ...openWindow.limits, global: before + 2 },
      });
      expect(capped.jobs.find((job) => job.petId === capPet)).toBeUndefined();
      // Cota vence sobre "já entregue" quando os dois ocorrem na mesma chamada (dedupPet já tinha
      // set, capPet bateu no teto): é o único dos quatro motivos em que esperar resolve.
      expect(capped.skipReason).toBe('daily_quota');

      const sessionPet = await makeEligiblePet('session-cap');
      const sessionCapped = await generationRepo.createSignupMiniSetsWithinDailyLimits(userId, 0, openWindow);
      expect(sessionCapped.jobs.find((job) => job.petId === sessionPet)).toBeUndefined();
      expect(sessionCapped.skipReason).toBe('daily_quota');
    } finally {
      await pool.query('DELETE FROM pet_members WHERE pet_id = ANY($1::uuid[])', [fixturePetIds]);
      await pool.query('DELETE FROM pets WHERE id = ANY($1::uuid[])', [fixturePetIds]);
      await pool.end();
    }
  });

  it('signup não usa portrait de outro tutor indicado no avatarUri do pet', async () => {
    const pool = new Pool({ connectionString: databaseUrl });
    const victimJobId = genId();
    const victimAvatar = `memory://jobs/${victimJobId}/heroi.png`;
    let attackerPetId: string | undefined;

    try {
      await pool.query(
        `INSERT INTO generation_jobs
           (id, status, style, mode, generation_units, input_photo_ref, requested_by, result,
            consent_accepted_at, consent_policy_version)
         VALUES ($1, 'done', 'pixar', 'single', 1, $2, $3, $4::jsonb, now(), 'victim-consent-v1')`,
        [victimJobId, 'memory://victim-input.png', otherUserId, JSON.stringify({ portraitUrl: victimAvatar })],
      );

      const attackerPet = await request(app.getHttpServer())
        .post('/pets')
        .set('Authorization', 'Bearer e2e-attacker')
        .send({ name: 'Pet atacante', species: 'cat' })
        .expect(201);
      attackerPetId = attackerPet.body.id as string;

      await request(app.getHttpServer())
        .patch(`/pets/${attackerPetId}`)
        .set('Authorization', 'Bearer e2e-attacker')
        .send({ avatarUri: victimAvatar })
        .expect(200);

      await request(app.getHttpServer())
        .post('/onboarding/signup-mini-set')
        .set('Authorization', 'Bearer e2e-attacker')
        .expect(202)
        .expect(({ body }) => expect(body).toMatchObject({
          enqueued: 0,
          alreadyEvaluated: false,
        }));

      const attackerJobs = await pool.query(
        `SELECT gj.id, gj.consent_policy_version
         FROM generation_jobs gj
         JOIN users u ON u.id = gj.requested_by
         WHERE u.clerk_user_id = 'user_test_attacker' AND gj.mode = 'set'`,
      );
      expect(attackerJobs.rows).toEqual([]);
    } finally {
      await pool.query(
        `DELETE FROM generation_jobs
         WHERE id = $1 OR requested_by = (SELECT id FROM users WHERE clerk_user_id = 'user_test_attacker')`,
        [victimJobId],
      );
      if (attackerPetId) {
        await pool.query('DELETE FROM pet_members WHERE pet_id = $1', [attackerPetId]);
        await pool.query('DELETE FROM pets WHERE id = $1', [attackerPetId]);
      }
      await pool.query("DELETE FROM users WHERE clerk_user_id = 'user_test_attacker'");
      await pool.end();
    }
  });

  it('CRUD /pets/:petId/immunizations persiste e restringe por membership', async () => {
    const pet = await request(app.getHttpServer())
      .post('/pets')
      .set('Authorization', 'Bearer e2e-user')
      .send({ name: 'Nino Imunização', species: 'dog' })
      .expect(201);
    const immunizationPetId = pet.body.id as string;

    const created = await request(app.getHttpServer())
      .post(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .send({
        kind: 'vaccine',
        name: 'V4',
        product: 'Vet Labs',
        administeredAt: '2026-07-19',
        nextDueAt: '2027-07-19',
        reminderDaysBefore: 7,
      })
      .expect(201);

    expect(created.body.immunization).toMatchObject({ name: 'V4', status: 'up_to_date' });
    expect(created.body.careEvent).toMatchObject({ type: 'immunization_logged', petId: immunizationPetId });
    const id = created.body.immunization.id as string;

    const verificationPool = new Pool({ connectionString: databaseUrl });
    const careEvent = await verificationPool.query(
      'SELECT type, pet_id FROM care_events WHERE source_id = $1',
      [id]
    );
    await verificationPool.end();
    expect(careEvent.rows).toEqual([{ type: 'immunization_logged', pet_id: immunizationPetId }]);

    await request(app.getHttpServer())
      .get(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));

    await request(app.getHttpServer())
      .patch(`/pets/${immunizationPetId}/immunizations/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ notes: 'Aplicada na clínica' })
      .expect(200)
      .expect(({ body }) => expect(body.notes).toBe('Aplicada na clínica'));

    await request(app.getHttpServer())
      .get(`/pets/${immunizationPetId}/immunizations/${id}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/pets/${immunizationPetId}/immunizations/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);
    await request(app.getHttpServer())
      .get(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200, []);

    const orphaned = await request(app.getHttpServer())
      .post(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ kind: 'vaccine', name: 'V8', administeredAt: '2026-07-19' })
      .expect(201);
    const orphanedId = orphaned.body.immunization.id as string;

    await request(app.getHttpServer())
      .delete(`/pets/${immunizationPetId}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);

    await request(app.getHttpServer())
      .post(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ kind: 'vaccine', name: 'V10', administeredAt: '2026-07-19' })
      .expect(404);
    await request(app.getHttpServer())
      .get(`/pets/${immunizationPetId}/immunizations`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(404);
    await request(app.getHttpServer())
      .get(`/pets/${immunizationPetId}/immunizations/${orphanedId}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/pets/${immunizationPetId}/immunizations/${orphanedId}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ notes: 'Não deve atualizar' })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/pets/${immunizationPetId}/immunizations/${orphanedId}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(404);
  });

  it('CRUD /pets/:petId/weights persiste cuidado e restringe membership', async () => {
    const created = await request(app.getHttpServer())
      .post(`/pets/${petId}/weights`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ weightKg: 12.5, measuredAt: '2026-07-19' })
      .expect(201);
    expect(created.body).toMatchObject({ weightKg: 12.5, measuredAt: '2026-07-19' });
    const id = created.body.id as string;

    await request(app.getHttpServer())
      .get(`/pets/${petId}/weights`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
    await request(app.getHttpServer())
      .get(`/pets/${petId}/weights/${id}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/pets/${petId}/weights/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ weightKg: 12.8 })
      .expect(200)
      .expect(({ body }) => expect(body.weightKg).toBe(12.8));

    const verificationPool = new Pool({ connectionString: databaseUrl });
    const care = await verificationPool.query(
      "SELECT type FROM care_events WHERE type = 'weight_logged' AND source_id = $1",
      [id]
    );
    await verificationPool.end();
    expect(care.rows).toEqual([{ type: 'weight_logged' }]);

    await request(app.getHttpServer())
      .delete(`/pets/${petId}/weights/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);
    const correctionPool = new Pool({ connectionString: databaseUrl });
    const removedCare = await correctionPool.query(
      "SELECT type FROM care_events WHERE type = 'weight_logged' AND source_id = $1",
      [id]
    );
    await correctionPool.end();
    expect(removedCare.rows).toEqual([]);
  });

  it('CRUD /pets/:petId/diets persiste cuidado e restringe membership', async () => {
    const created = await request(app.getHttpServer())
      .post(`/pets/${petId}/diets`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ foodName: 'Ração habitual', portionAmount: 80, portionUnit: 'g', mealsPerDay: 2, times: ['08:00', '20:00'] })
      .expect(201);
    const id = created.body.id as string;
    expect(created.body).toMatchObject({ portionAmount: 80, mealsPerDay: 2 });
    await request(app.getHttpServer()).get(`/pets/${petId}/diets`).set('Authorization', 'Bearer e2e-user').expect(200).expect(({ body }) => expect(body).toHaveLength(1));
    await request(app.getHttpServer()).get(`/pets/${petId}/diets/${id}`).set('Authorization', 'Bearer e2e-other').expect(404);
    await request(app.getHttpServer()).patch(`/pets/${petId}/diets/${id}`).set('Authorization', 'Bearer e2e-other').send({ portionAmount: 999 }).expect(404);
    await request(app.getHttpServer()).delete(`/pets/${petId}/diets/${id}`).set('Authorization', 'Bearer e2e-other').expect(404);
    await request(app.getHttpServer()).patch(`/pets/${petId}/diets/${id}`).set('Authorization', 'Bearer e2e-user').send({ portionAmount: 90 }).expect(200).expect(({ body }) => expect(body.portionAmount).toBe(90));
    const verificationPool = new Pool({ connectionString: databaseUrl });
    const care = await verificationPool.query("SELECT type FROM care_events WHERE type = 'diet_plan_saved' AND source_id = $1", [id]);
    await verificationPool.end();
    expect(care.rows).toEqual([{ type: 'diet_plan_saved' }]);
    await request(app.getHttpServer()).delete(`/pets/${petId}/diets/${id}`).set('Authorization', 'Bearer e2e-user').expect(204);
    const correctionPool = new Pool({ connectionString: databaseUrl });
    const removedCare = await correctionPool.query("SELECT type FROM care_events WHERE type = 'diet_plan_saved' AND source_id = $1", [id]);
    await correctionPool.end();
    expect(removedCare.rows).toEqual([]);
  });

  it('CRUD /pets/:petId/medical-records persiste anexos e restringe membership', async () => {
    const created = await request(app.getHttpServer())
      .post(`/pets/${petId}/medical-records`)
      .set('Authorization', 'Bearer e2e-user')
      .send({
        type: 'exam',
        title: 'Hemograma',
        occurredAt: '2026-07-18',
        attachments: [
          {
            name: 'resultado.pdf',
            mimeType: 'application/pdf',
            dataUrl: 'data:application/pdf;base64,QUJD',
          },
        ],
      })
      .expect(201);
    const id = created.body.id as string;
    expect(created.body).toMatchObject({
      title: 'Hemograma',
      attachments: [{ name: 'resultado.pdf', mimeType: 'application/pdf' }],
    });
    expect(created.body.attachments[0].url).toContain('medical-records/');

    await request(app.getHttpServer())
      .get(`/pets/${petId}/medical-records`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
    await request(app.getHttpServer())
      .get(`/pets/${petId}/medical-records/${id}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/pets/${petId}/medical-records/${id}`)
      .set('Authorization', 'Bearer e2e-other')
      .send({ title: 'Vazamento' })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/pets/${petId}/medical-records/${id}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/pets/${petId}/medical-records/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ title: 'Hemograma completo' })
      .expect(200)
      .expect(({ body }) => expect(body.title).toBe('Hemograma completo'));

    const verificationPool = new Pool({ connectionString: databaseUrl });
    const care = await verificationPool.query(
      "SELECT type FROM care_events WHERE type = 'medical_record_saved' AND source_id = $1",
      [id]
    );
    await verificationPool.end();
    expect(care.rows).toEqual([{ type: 'medical_record_saved' }]);

    await request(app.getHttpServer())
      .delete(`/pets/${petId}/medical-records/${id}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);
    const correctionPool = new Pool({ connectionString: databaseUrl });
    const removedCare = await correctionPool.query(
      "SELECT type FROM care_events WHERE type = 'medical_record_saved' AND source_id = $1",
      [id]
    );
    await correctionPool.end();
    expect(removedCare.rows).toEqual([]);
  });

  it('CRUD e confirmação de dose persistem e respeitam membership', async () => {
    const created = await request(app.getHttpServer())
      .post(`/pets/${petId}/medications`)
      .set('Authorization', 'Bearer e2e-user')
      .send({
        name: 'Antibiótico',
        dosage: '1 comprimido',
        times: ['08:00', '20:00'],
        startsAt: '2026-07-19',
        endsAt: '2026-07-25',
      })
      .expect(201);
    const medicationId = created.body.id as string;

    await request(app.getHttpServer())
      .get(`/pets/${petId}/medications`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200)
      .expect(({ body }) => expect(body).toHaveLength(1));
    const agenda = await request(app.getHttpServer())
      .get(`/pets/${petId}/medications/agenda?date=2026-07-19&timezoneOffsetMinutes=0`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200);
    expect(agenda.body).toHaveLength(2);
    const scheduledAt = agenda.body[0].scheduledAt as string;

    await request(app.getHttpServer())
      .get(`/pets/${petId}/daily-digest?date=2026-07-19&timezoneOffsetMinutes=0`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
    await request(app.getHttpServer())
      .get(`/pets/${petId}/daily-digest?date=2026-07-19&timezoneOffsetMinutes=0`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(200)
      .expect(({ body }) => {
        expect(body.state).toBe('pending');
        expect(body.items.filter((item: { kind: string }) => item.kind === 'medication')).toHaveLength(2);
        expect(body.items).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'weight' })]));
      });

    await request(app.getHttpServer())
      .post(`/pets/${petId}/medications/${medicationId}/doses`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ scheduledAt, status: 'missed', timezoneOffsetMinutes: 0 })
      .expect(201)
      .expect(({ body }) => expect(body.careEvent).toBeNull());
    const given = await request(app.getHttpServer())
      .post(`/pets/${petId}/medications/${medicationId}/doses`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ scheduledAt, status: 'given', timezoneOffsetMinutes: 0 })
      .expect(201);
    expect(given.body).toMatchObject({
      dose: { status: 'given' },
      careEvent: { type: 'medication_dose_given' },
    });

    const verificationPool = new Pool({ connectionString: databaseUrl });
    const persisted = await verificationPool.query(
      'SELECT status FROM medication_doses WHERE medication_id = $1 AND scheduled_at = $2',
      [medicationId, scheduledAt]
    );
    const care = await verificationPool.query(
      "SELECT type FROM care_events WHERE type = 'medication_dose_given' AND source_id = $1",
      [given.body.dose.id]
    );
    await verificationPool.end();
    expect(persisted.rows).toEqual([{ status: 'given' }]);
    expect(care.rows).toEqual([{ type: 'medication_dose_given' }]);

    await request(app.getHttpServer())
      .post(`/pets/${petId}/medications/${medicationId}/doses`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ scheduledAt, status: 'missed', timezoneOffsetMinutes: 0 })
      .expect(201);
    const correctionPool = new Pool({ connectionString: databaseUrl });
    const correctedDose = await correctionPool.query(
      'SELECT status FROM medication_doses WHERE medication_id = $1 AND scheduled_at = $2',
      [medicationId, scheduledAt]
    );
    const correctedCare = await correctionPool.query(
      "SELECT type FROM care_events WHERE type = 'medication_dose_given' AND source_id = $1",
      [given.body.dose.id]
    );
    await correctionPool.end();
    expect(correctedDose.rows).toEqual([{ status: 'missed' }]);
    expect(correctedCare.rows).toEqual([]);

    const conversation = await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations`)
      .set('Authorization', 'Bearer e2e-user')
      .send({})
      .expect(201);
    expect(conversation.body.personaName).toBe('Dr. Nina Maria');

    const chatTurnId = genId();
    const answer = await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations/${conversation.body.id}/messages`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ clientMessageId: chatTurnId, content: 'Qual é o peso e a medicação registrados?' })
      .expect(202);
    expect(answer.body).toMatchObject({ role: 'assistant', status: 'queued' });
    expect(answer.headers['x-ratelimit-limit-drpet']).toBe('7');
    expect(answer.body.disclaimer).toContain('não substitui consulta veterinária');

    let detail: { messages?: Array<Record<string, unknown>> } = {};
    for (let i = 0; i < 20; i++) {
      detail = (await request(app.getHttpServer())
        .get(`/pets/${petId}/chat/conversations/${conversation.body.id}`)
        .set('Authorization', 'Bearer e2e-user')
        .expect(200)).body as { messages?: Array<Record<string, unknown>> };
      if (detail.messages?.[1]?.status === 'completed') break;
      await sleep(25);
    }
    expect(detail.messages).toHaveLength(2);
    expect(detail.messages?.[1]).toMatchObject({ status: 'completed', modelId: 'anthropic-e2e' });
    const chatCostPool = new Pool({ connectionString: databaseUrl });
    const chatCost = await chatCostPool.query(
      'SELECT input_tokens, output_tokens, total_cost_usd::text AS total_cost_usd FROM chat_messages WHERE id = $1',
      [detail.messages?.[1]?.id],
    );
    await chatCostPool.end();
    expect(chatCost.rows).toEqual([
      { input_tokens: 120, output_tokens: 40, total_cost_usd: expectedChatCostUsd },
    ]);
    expect(chatComplete).toHaveBeenCalledWith(expect.objectContaining({
      system: expect.stringContaining('Dr. Nina Maria'),
      healthContext: expect.stringContaining('Antibiótico'),
    }));
    await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations/${conversation.body.id}/messages`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ clientMessageId: chatTurnId, content: 'Retry idempotente' })
      .expect(202)
      .expect(({ body }) => expect(body.id).toBe(answer.body.id));
    await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations/${conversation.body.id}/messages`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ clientMessageId: genId(), content: 'Segunda mensagem paga do dia' })
      .expect(429)
      .expect(({ body }) => expect(body).toMatchObject({
        statusCode: 429, code: 'drpet_daily_message_quota_exhausted', limit: 1,
      }));
    const membershipPool = new Pool({ connectionString: databaseUrl });
    await membershipPool.query('INSERT INTO pet_members (pet_id, user_id) VALUES ($1, $2)', [petId, otherUserId]);
    await membershipPool.end();
    const otherConversation = await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations`)
      .set('Authorization', 'Bearer e2e-other')
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations/${otherConversation.body.id}/messages`)
      .set('Authorization', 'Bearer e2e-other')
      .send({ clientMessageId: genId(), content: 'Mensagem de outro tutor.' })
      .expect(429)
      .expect(({ body }) => expect(body).toMatchObject({
        statusCode: 429, code: 'drpet_daily_global_quota_exhausted', limit: 1,
      }));
    const config = app.get(ConfigService);
    config.set('DRPET_KILL_SWITCH', true);
    expect(config.get('DRPET_KILL_SWITCH')).toBe(true);
    await request(app.getHttpServer())
      .post(`/pets/${petId}/chat/conversations/${conversation.body.id}/messages`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ clientMessageId: genId(), content: 'Mensagem bloqueada pelo kill switch.' })
      .expect(({ status, body }) => {
        expect(body).toMatchObject({ code: 'drpet_kill_switch_enabled' });
        expect(status).toBe(503);
      });
    const cleanupMembershipPool = new Pool({ connectionString: databaseUrl });
    await cleanupMembershipPool.query('DELETE FROM pet_members WHERE pet_id = $1 AND user_id = $2', [petId, otherUserId]);
    await cleanupMembershipPool.end();
    await request(app.getHttpServer())
      .get(`/pets/${petId}/chat/conversations/${conversation.body.id}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);

    await request(app.getHttpServer())
      .get(`/pets/${petId}/medications/${medicationId}`)
      .set('Authorization', 'Bearer e2e-other')
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/pets/${petId}/medications/${medicationId}`)
      .set('Authorization', 'Bearer e2e-user')
      .send({ dosage: '2 comprimidos' })
      .expect(200)
      .expect(({ body }) => expect(body.dosage).toBe('2 comprimidos'));
    await request(app.getHttpServer())
      .delete(`/pets/${petId}/medications/${medicationId}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);

    await request(app.getHttpServer())
      .delete(`/pets/${petId}`)
      .set('Authorization', 'Bearer e2e-user')
      .expect(204);

    await request(app.getHttpServer())
      .get('/pets')
      .set('Authorization', 'Bearer e2e-user')
      .expect(200, []);
  });
});

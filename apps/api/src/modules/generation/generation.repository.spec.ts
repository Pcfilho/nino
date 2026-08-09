import { drizzle } from 'drizzle-orm/node-postgres';
import { PgDialect } from 'drizzle-orm/pg-core';

import type { Database } from '../../db/drizzle.module';
import { pets } from '../../db/schema/pets';
import { GcsStorage } from './cloud-storage';
import { GenerationRepository } from './generation.repository';
import type { GenerationQuotaWindow } from './generation-budget';

function startOfUtcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function quotaWindow(limits: GenerationQuotaWindow['limits']): GenerationQuotaWindow {
  return { limits, since: startOfUtcDay() };
}

function query(result: unknown[], whereValues: unknown[]) {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: (value: unknown) => { whereValues.push(value); return chain; },
    orderBy: () => chain,
    limit: () => chain,
    then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

function storageFake() {
  return new GcsStorage('nino-assets', 3600, {
    save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
  });
}

function txWith(selectResults: unknown[][]) {
  const whereValues: unknown[] = [];
  return {
    execute: jest.fn(),
    select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
    insert: jest.fn(() => ({
      values: (value: Record<string, unknown>) => ({
        returning: async () => [{ ...value, createdAt: new Date(), updatedAt: new Date() }],
      }),
    })),
  };
}

describe('GenerationRepository signup mini-set', () => {
  it('exige fonte do tutor e persiste referência e consentimento canônicos', async () => {
    const signedAvatar = 'https://storage.googleapis.com/nino-assets/jobs/source/heroi.png?X-Goog-Signature=abc';
    const canonicalAvatar = 'gs://nino-assets/jobs/source/heroi.png';
    const whereValues: unknown[] = [];
    const inserted: Array<Record<string, unknown>> = [];
    const selectResults = [
      [{ units: 0 }],
      [{ units: 0 }],
      [{ count: 0 }],
      [{ id: '018f47e2-7d9a-7f21-a506-4b6be6f27abe', avatarUri: signedAvatar }],
      [],
      [{
        style: 'pixar', portraitUrl: signedAvatar,
        consentAcceptedAt: new Date('2026-07-22T00:00:00Z'), consentPolicyVersion: 'v1',
      }],
    ];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(() => ({
        values: (value: Record<string, unknown>) => {
          inserted.push(value);
          return { returning: async () => [{ ...value, createdAt: new Date(), updatedAt: new Date() }] };
        },
      })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    const repo = new GenerationRepository(db, storage);

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits('user-1', 3, quotaWindow({
      global: 25,
      acquisitionReserve: 15,
      regeneration: 10,
    }));

    expect(jobs).toHaveLength(1);
    expect(skipReason).toBeNull();
    expect(inserted[0]?.inputPhotoRef).toBe(canonicalAvatar);
    expect(inserted[0]?.budgetBucket).toBe('regeneration');
    const seen = new WeakSet<object>();
    const serializedSourceCondition = JSON.stringify(whereValues.at(-1), (_key, value: unknown) => {
      if (value && typeof value === 'object') {
        if (seen.has(value)) return undefined;
        seen.add(value);
      }
      return value;
    });
    expect(serializedSourceCondition).toContain(canonicalAvatar);
    expect(serializedSourceCondition).toContain('user-1');
    expect(serializedSourceCondition).not.toContain('X-Goog-Signature');
    expect(inserted[0]?.consentPolicyVersion).toBe('v1');
  });
});

describe('GenerationRepository signup mini-set · skipReason (#494)', () => {
  const GENEROUS_LIMITS = { global: 10_000, acquisitionReserve: 1, regeneration: 9_999 };

  it('nenhum pet elegível → no_eligible_pet', async () => {
    const tx = txWith([[{ units: 0 }], [{ units: 0 }], [{ count: 0 }], []]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 3, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('no_eligible_pet');
  });

  it('pet elegível já tem set → already_delivered', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }], [{ count: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [{ id: 'existing-set-job' }],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 3, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('already_delivered');
  });

  it('sem geração original consentida para usar de base → no_consented_source', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }], [{ count: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 3, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('no_consented_source');
  });

  it('cota do dia estourada (sessionLimit 0) → daily_quota', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }], [{ count: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 0, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
  });

  it('pet-A já entregue + pet-B estourou cota, na mesma chamada → daily_quota vence', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }], [{ count: 0 }],
      [
        { id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' },
        { id: 'pet-b', avatarUri: 'gs://nino-assets/jobs/b/portrait.png' },
      ],
      [{ id: 'existing-set-job' }],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 0, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
  });
});

describe('GenerationRepository set completo Pro (#111)', () => {
  const GENEROUS_LIMITS = { global: 10_000, acquisitionReserve: 1, regeneration: 1, proFull: 9_999 };

  function serialize(value: unknown): string {
    const seen = new WeakSet<object>();
    return JSON.stringify(value, (_key, v: unknown) => {
      if (v && typeof v === 'object') {
        if (seen.has(v)) return undefined;
        seen.add(v);
      }
      return v;
    });
  }

  it('cria o job no balde PRÓPRIO (pro_full), com todas as expressões não-herói', async () => {
    const signedAvatar = 'https://storage.googleapis.com/nino-assets/jobs/source/heroi.png?X-Goog-Signature=abc';
    const canonicalAvatar = 'gs://nino-assets/jobs/source/heroi.png';
    const tx = txWith([
      [{ units: 0 }],
      [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: signedAvatar }],
      [],
      [{
        style: 'pixar', portraitUrl: signedAvatar,
        consentAcceptedAt: new Date('2026-07-22T00:00:00Z'), consentPolicyVersion: 'v1',
      }],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(GENEROUS_LIMITS),
    );

    expect(skipReason).toBeNull();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      mode: 'set',
      generationUnits: 4,
      budgetBucket: 'pro_full',
      inputPhotoRef: canonicalAvatar,
      petId: 'pet-a',
      requestedBy: 'user-1',
    });
  });

  it('a agregação do balde Pro filtra por pro_full — nunca por regeneration/acquisition', async () => {
    const whereValues: unknown[] = [];
    const selectResults = [[{ units: 0 }], [{ units: 0 }], []];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(),
    };
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    await repo.createFullExpressionSetsWithinDailyLimits('user-1', quotaWindow(GENEROUS_LIMITS));

    const proFullFilter = serialize(whereValues[1]);
    expect(proFullFilter).toContain('pro_full');
    expect(proFullFilter).not.toContain('"regeneration"');
    expect(proFullFilter).not.toContain('"acquisition"');
  });

  it('pet elegível já com set completo → already_delivered, sem consultar fonte', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [{ id: 'existing-full-set-job' }],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('already_delivered');
  });

  it('sem geração original consentida para usar de base → no_consented_source', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('no_consented_source');
  });

  it('sem headroom (global já reservado para aquisição/regeração) → daily_quota, sem custo', async () => {
    const APERTADOS_LIMITS = { global: 25, acquisitionReserve: 15, regeneration: 10, proFull: 20 };
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(APERTADOS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
    expect(tx.select).toHaveBeenCalledTimes(4);
  });

  it('respeita o teto GLOBAL mesmo com o balde pro_full livre', async () => {
    const tx = txWith([
      [{ units: 24 }], // global quase no teto
      [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [],
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow({ global: 25, acquisitionReserve: 0, regeneration: 0, proFull: 20 }),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
  });
});

describe('GenerationRepository budget identity', () => {
  it('classifica por user OR anonSession sem alterar a identidade da quota de sessão', async () => {
    const whereValues: unknown[] = [];
    const inserted: Array<Record<string, unknown>> = [];
    const selectResults = [
      [{ count: 1 }],
      [{ units: 0 }],
      [{ units: 0 }],
      [{ count: 0 }],
    ];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(() => ({
        values: (value: Record<string, unknown>) => { inserted.push(value); },
      })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    const repo = new GenerationRepository(db, storage);

    await repo.createWithinDailyLimits({
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27abf',
      status: 'queued',
      style: 'pixar',
      mode: 'single',
      generationUnits: 1,
      inputPhotoRef: 'gs://nino-assets/jobs/source/input.jpg',
      petId: null,
      requestedBy: 'user-converted',
      anonSessionId: 'aha-session',
      consentAcceptedAt: new Date('2026-07-22T00:00:00Z'),
      consentPolicyVersion: 'v1',
    }, 3, quotaWindow({ global: 25, acquisitionReserve: 15, regeneration: 10 }));

    const seen = new WeakSet<object>();
    const serializedConditions = JSON.stringify(whereValues, (_key, value: unknown) => {
      if (value && typeof value === 'object') {
        if (seen.has(value)) return undefined;
        seen.add(value);
      }
      return value;
    });
    expect(serializedConditions).toContain('user-converted');
    expect(serializedConditions).toContain('aha-session');
    expect(inserted[0]?.budgetBucket).toBe('regeneration');
  });
});

describe('GenerationRepository reclaim pós-signup (#366)', () => {
  function compiledWhere(where: unknown): { sql: string; params: unknown[] } {
    const query = new PgDialect().sqlToQuery(where as never);
    return { sql: query.sql, params: query.params };
  }

  function repoWith(updated: Array<{ id: string }>, matched = updated.length) {
    const captured: { where?: unknown; set?: unknown } = {};
    const tx = {
      select: () => ({ from: () => ({ where: async () => [{ count: matched }] }) }),
      update: () => ({
        set: (value: unknown) => {
          captured.set = value;
          return {
            where: (value2: unknown) => {
              captured.where = value2;
              return { returning: async () => updated };
            },
          };
        },
      }),
    };
    const db = {
      transaction: (operation: (value: typeof tx) => unknown) => operation(tx),
    } as unknown as Database;
    return { repo: new GenerationRepository(db, {} as never), captured };
  }

  it('só reclama sessão AINDA NÃO reclamada e dentro da janela', async () => {
    const { repo, captured } = repoWith([{ id: 'job-1' }]);

    const result = await repo.reclaimAnonymousJobs('user-1', 'sess-abc', 30);

    expect(result).toEqual({ claimed: 1, matched: 1 });
    const { sql, params } = compiledWhere(captured.where);
    expect(sql).toBe(
      '("generation_jobs"."anon_session_id" = $1 and "generation_jobs"."requested_by" is null' +
        ' and "generation_jobs"."created_at" >= $2)',
    );
    expect(params[0]).toBe('sess-abc');
    const notBefore = params[1] as Date | string;
    const notBeforeMs = new Date(notBefore).getTime();
    const esperado = Date.now() - 30 * 24 * 60 * 60 * 1000;
    expect(Math.abs(notBeforeMs - esperado)).toBeLessThan(60_000);
  });

  it('escreve o dono como sendo o CHAMADOR, nunca outro identificador', async () => {
    const { repo, captured } = repoWith([{ id: 'job-1' }]);

    await repo.reclaimAnonymousJobs('user-1', 'sess-abc', 30);

    expect(captured.set).toMatchObject({ requestedBy: 'user-1' });
  });

  it('reporta matched > claimed quando a sessão existe mas já pertence a outra conta', async () => {
    const { repo } = repoWith([], 2);

    await expect(repo.reclaimAnonymousJobs('ladrao', 'sess-alheia', 30)).resolves.toEqual({
      claimed: 0,
      matched: 2,
    });
  });
});


describe('GenerationRepository isenção da segunda tentativa guiada (#361)', () => {
  function repoQueDeriva(negatives: number, exemptions: number) {
    const inserted: Array<Record<string, unknown>> = [];
    const selectResults = [
      [{ count: 1 }],
      [{ negatives, exemptions }],
      [{ units: 0 }],
      [{ units: 99 }],
      [{ count: 0 }],
    ];
    const whereValues: unknown[] = [];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(() => ({
        values: (value: Record<string, unknown>) => { inserted.push(value); },
      })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    return { repo: new GenerationRepository(db, storage), inserted };
  }

  const row = {
    id: '018f47e2-7d9a-7f21-a506-4b6be6f27ac0',
    status: 'queued' as const,
    style: 'pixar',
    mode: 'single' as const,
    generationUnits: 1,
    inputPhotoRef: 'gs://nino-assets/jobs/source/input.jpg',
    petId: null,
    requestedBy: null,
    anonSessionId: 'sessao-1',
    consentAcceptedAt: new Date('2026-07-25T00:00:00Z'),
    consentPolicyVersion: 'v1',
  };
  const window = quotaWindow({ global: 25, acquisitionReserve: 15, regeneration: 10 });

  it('rating negativo e nenhuma isenção usada: a tentativa entra como exempt e NÃO é barrada', async () => {
    const { repo, inserted } = repoQueDeriva(1, 0);

    await repo.createWithinDailyLimits(row, 3, window);

    expect(inserted[0]).toMatchObject({ budgetBucket: 'exempt' });
  });

  it('isenção já gasta na mesma sessão: volta a ser regeração e o teto volta a valer', async () => {
    const { repo } = repoQueDeriva(1, 1);

    await expect(repo.createWithinDailyLimits(row, 3, window)).rejects.toMatchObject({
      status: 429,
    });
  });

  it('sem rating negativo nenhum, continua regeração', async () => {
    const { repo } = repoQueDeriva(0, 0);

    await expect(repo.createWithinDailyLimits(row, 3, window)).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('GenerationRepository chave de cota (#126)', () => {
  function capturaFiltroDeIdentidade(row: Record<string, unknown>) {
    const whereValues: unknown[] = [];
    const selectResults = [[{ count: 0 }], [{ units: 0 }], [{ units: 0 }], [{ count: 0 }]];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(() => ({ values: () => undefined })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    const repo = new GenerationRepository(db, storage);
    const base = {
      id: '018f47e2-7d9a-7f21-a506-4b6be6f27ac1',
      status: 'queued' as const,
      style: 'pixar',
      mode: 'single' as const,
      generationUnits: 1,
      inputPhotoRef: 'gs://nino-assets/jobs/source/input.jpg',
      petId: null,
      requestedBy: null,
      anonSessionId: 'sessao-descartavel',
      appInstanceId: null,
      consentAcceptedAt: new Date('2026-07-25T00:00:00Z'),
      consentPolicyVersion: 'v1',
    };
    return {
      run: () => repo.createWithinDailyLimits({ ...base, ...row } as never, 3, quotaWindow({
        global: 25, acquisitionReserve: 15, regeneration: 10,
      })),
      whereValues,
    };
  }

  function sqlDe(where: unknown): string {
    return new PgDialect().sqlToQuery(where as never).sql;
  }

  it('com App Check verificado, a cota é chaveada pela INSTALAÇÃO, não pelo anonSessionId do corpo', async () => {
    const { run, whereValues } = capturaFiltroDeIdentidade({ appInstanceId: 'instalacao-1' });
    await run();

    const filtroDeSessao = sqlDe(whereValues.at(-1));
    expect(filtroDeSessao).toContain('"app_instance_id" =');
    expect(filtroDeSessao).not.toContain('"anon_session_id" =');
  });

  it('sem App Check (dev), cai de volta no anonSessionId — que é o que existe', async () => {
    const { run, whereValues } = capturaFiltroDeIdentidade({ appInstanceId: null });
    await run();

    expect(sqlDe(whereValues.at(-1))).toContain('"anon_session_id" =');
  });

  it('tutor autenticado continua sendo a identidade autoritativa', async () => {
    const { run, whereValues } = capturaFiltroDeIdentidade({
      requestedBy: '018f47e2-7d9a-7f21-a506-4b6be6f27ac2',
      appInstanceId: 'instalacao-1',
    });
    await run();

    const filtroDeSessao = sqlDe(whereValues.at(-1));
    expect(filtroDeSessao).toContain('"requested_by" =');
    expect(filtroDeSessao).not.toContain('"app_instance_id" =');
  });
});

describe('GenerationRepository falha sem custo não queima cota (#399)', () => {
  function sqlDasSomas() {
    const whereValues: unknown[] = [];
    const selectResults = [[{ count: 0 }], [{ units: 0 }], [{ units: 0 }], [{ count: 0 }]];
    const tx = {
      execute: jest.fn(),
      select: jest.fn(() => query(selectResults.shift() ?? [], whereValues)),
      insert: jest.fn(() => ({ values: () => undefined })),
    };
    const db = { transaction: (operation: (value: typeof tx) => unknown) => operation(tx) } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    return { repo: new GenerationRepository(db, storage), whereValues };
  }

  const row = {
    id: '018f47e2-7d9a-7f21-a506-4b6be6f27ac3',
    status: 'queued' as const,
    style: 'pixar',
    mode: 'single' as const,
    generationUnits: 1,
    inputPhotoRef: 'gs://nino-assets/jobs/source/input.jpg',
    petId: null,
    requestedBy: null,
    anonSessionId: 'sessao-1',
    appInstanceId: null,
    consentAcceptedAt: new Date('2026-07-25T00:00:00Z'),
    consentPolicyVersion: 'v1',
  };

  it('exclui do contador a falha que não custou nada — e SÓ ela', async () => {
    const { repo, whereValues } = sqlDasSomas();
    await repo.createWithinDailyLimits(row as never, 3, quotaWindow({
      global: 25, acquisitionReserve: 15, regeneration: 10,
    }));

    const somaGlobal = new PgDialect().sqlToQuery(whereValues[1] as never).sql;
    expect(somaGlobal).toContain("not (");
    expect(somaGlobal).toContain("\"status\" = 'failed'");
    expect(somaGlobal).toContain('"total_cost_usd" = 0');
  });

  it('a condição é conjuntiva: falha COM custo continua contando', async () => {
    const { repo, whereValues } = sqlDasSomas();
    await repo.createWithinDailyLimits(row as never, 3, quotaWindow({
      global: 25, acquisitionReserve: 15, regeneration: 10,
    }));

    const somaGlobal = new PgDialect().sqlToQuery(whereValues[1] as never).sql;
    expect(somaGlobal).toContain("\"status\" = 'failed' and \"generation_jobs\".\"total_cost_usd\" = 0");
    expect(somaGlobal).not.toContain("\"status\" = 'failed' or");
  });
});

describe('GenerationRepository curto-circuito do mini-set (#495)', () => {
  const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27ac4';

  type Filtro = { from?: unknown; on?: unknown; where?: unknown };

  function capturaFiltros(filtros: Filtro[], resultados: unknown[][]) {
    return () => {
      const filtro: Filtro = {};
      filtros.push(filtro);
      const resultado = resultados.shift() ?? [];
      const join = (_table: unknown, on: unknown) => { filtro.on = on; return chain; };
      const chain = {
        from: (table: unknown) => { filtro.from = table; return chain; },
        innerJoin: join,
        leftJoin: join,
        where: (where: unknown) => { filtro.where = where; return chain; },
        orderBy: () => chain,
        limit: () => chain,
        then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(resultado).then(resolve, reject),
      };
      return chain;
    };
  }

  function compilado(node: unknown, rotulo: string): { sql: string; params: unknown[] } {
    if (node === undefined) throw new Error(`sem nó SQL para compilar: ${rotulo}`);
    const compiled = new PgDialect().sqlToQuery(node as never);
    return { sql: compiled.sql, params: compiled.params };
  }

  function storageFake() {
    return new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
  }

  async function filtroDoCaminhoLeve(): Promise<Filtro> {
    const filtros: Filtro[] = [];
    const db = { select: capturaFiltros(filtros, [[]]) } as unknown as Database;
    await new GenerationRepository(db, storageFake()).hasPetEligibleForSignupMiniSet(USER_ID);

    expect(filtros).toHaveLength(1);
    return filtros[0] as Filtro;
  }

  async function filtroDoCaminhoPesado(): Promise<Filtro> {
    const filtros: Filtro[] = [];
    const tx = {
      execute: jest.fn(),
      select: capturaFiltros(filtros, [[{ units: 0 }], [{ units: 0 }], [{ count: 0 }], []]),
      insert: jest.fn(),
    };
    const db = {
      transaction: (operation: (value: typeof tx) => unknown) => operation(tx),
    } as unknown as Database;
    await new GenerationRepository(db, storageFake()).createSignupMiniSetsWithinDailyLimits(
      USER_ID, 3, quotaWindow({ global: 25, acquisitionReserve: 15, regeneration: 10 }),
    );

    const dePets = filtros.filter((filtro) => filtro.from === pets);
    expect(dePets).toHaveLength(1);
    return dePets[0] as Filtro;
  }

  it('a elegibilidade compilada é BYTE A BYTE a mesma nos dois caminhos', async () => {
    const leve = await filtroDoCaminhoLeve();
    const pesado = await filtroDoCaminhoPesado();

    expect(compilado(leve.where, 'where do caminho leve')).toEqual(
      compilado(pesado.where, 'where do caminho pesado'),
    );
    expect(compilado(leve.on, 'join do caminho leve')).toEqual(
      compilado(pesado.on, 'join do caminho pesado'),
    );
  });

  it('e a regra é a que o mini-set precisa: pet vivo COM avatar, do tutor que chamou', async () => {
    const leve = await filtroDoCaminhoLeve();

    expect(compilado(leve.where, 'where do caminho leve').sql).toBe(
      '("pets"."deleted_at" is null and "pets"."avatar_uri" is not null)',
    );
    expect(compilado(leve.on, 'join do caminho leve')).toEqual({
      sql: '("pet_members"."pet_id" = "pets"."id" and "pet_members"."user_id" = $1)',
      params: [USER_ID],
    });
  });

  it('a query inteira é um SELECT ... LIMIT 1 com INNER join — não só o predicado certo', async () => {
    let emitido = '';
    const pool = {
      query: (config: { text: string }) => {
        emitido = config.text;
        return Promise.resolve({ rows: [] });
      },
    };
    const db = drizzle(pool as never) as unknown as Database;

    await new GenerationRepository(db, storageFake()).hasPetEligibleForSignupMiniSet(USER_ID);

    expect(emitido).toBe(
      'select "pets"."id" from "pets" inner join "pet_members" on ("pet_members"."pet_id" = "pets"."id" and "pet_members"."user_id" = $1) where ("pets"."deleted_at" is null and "pets"."avatar_uri" is not null) limit $2',
    );
  });

  it('o curto-circuito não abre transação nem toma lock — é SELECT puro', async () => {
    const execute = jest.fn();
    const transaction = jest.fn();
    const db = {
      select: capturaFiltros([], [[]]), execute, transaction,
    } as unknown as Database;

    await new GenerationRepository(db, storageFake()).hasPetEligibleForSignupMiniSet(USER_ID);

    expect(execute).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('linha encontrada vira true; nenhuma vira false', async () => {
    const storage = storageFake();
    const achou = { select: capturaFiltros([], [[{ id: 'pet-1' }]]) } as unknown as Database;
    const vazio = { select: capturaFiltros([], [[]]) } as unknown as Database;

    await expect(new GenerationRepository(achou, storage).hasPetEligibleForSignupMiniSet(USER_ID))
      .resolves.toBe(true);
    await expect(new GenerationRepository(vazio, storage).hasPetEligibleForSignupMiniSet(USER_ID))
      .resolves.toBe(false);
  });
});

describe('GenerationRepository · adoção do retrato anônimo (#522)', () => {
  const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27ac9';
  const PET_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27aca';
  const JOB_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27acb';
  const RETRATO_ASSINADO =
    'https://storage.googleapis.com/nino-assets/jobs/abc/portrait.png?X-Goog-Signature=deadbeef';
  const RETRATO_DURAVEL = 'gs://nino-assets/jobs/abc/portrait.png';

  type Escrita = { set?: Record<string, unknown>; where?: unknown };

  function ambiente(resultados: unknown[][]) {
    const selects: unknown[] = [];
    const escritas: Escrita[] = [];
    const execute = jest.fn();
    const selectChain = () => {
      const resultado = resultados.shift() ?? [];
      const chain = {
        from: () => chain,
        innerJoin: () => chain,
        where: (where: unknown) => { selects.push(where); return chain; },
        orderBy: () => chain,
        limit: () => chain,
        then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(resultado).then(resolve, reject),
      };
      return chain;
    };
    const updateChain = () => {
      const escrita: Escrita = {};
      escritas.push(escrita);
      const chain = {
        set: (set: Record<string, unknown>) => { escrita.set = set; return chain; },
        where: (where: unknown) => { escrita.where = where; return chain; },
        returning: async () => [{ id: PET_ID }],
        then: (resolve: (value: unknown) => unknown) => Promise.resolve([{ id: PET_ID }]).then(resolve),
      };
      return chain;
    };
    const tx = { execute, select: selectChain, update: updateChain };
    const db = {
      transaction: (operation: (value: typeof tx) => unknown) => operation(tx),
    } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    return { db, storage, selects, escritas, execute };
  }

  function sqlDe(node: unknown): string {
    if (node === undefined) throw new Error('sem nó SQL para compilar');
    return new PgDialect().sqlToQuery(node as never).sql;
  }

  it('grava a referência DURÁVEL no avatar, mesmo quando o job guardou a URL assinada', async () => {
    const { db, storage, escritas } = ambiente([
      [{ id: PET_ID }],
      [{ id: JOB_ID, portraitUrl: RETRATO_ASSINADO }],
    ]);

    const adotado = await new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID);

    expect(escritas[0]?.set?.avatarUri).toBe(RETRATO_DURAVEL);
    expect(escritas[0]?.set?.avatarUri).not.toContain('X-Goog-Signature');
    expect(adotado).toEqual({ petId: PET_ID, portraitRef: RETRATO_DURAVEL });
  });

  it('só alcança pet sem avatar — e repete a guarda no UPDATE', async () => {
    const { db, storage, selects, escritas } = ambiente([
      [{ id: PET_ID }],
      [{ id: JOB_ID, portraitUrl: RETRATO_ASSINADO }],
    ]);

    await new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID);

    expect(sqlDe(selects[0])).toContain('"pets"."avatar_uri" is null');
    expect(sqlDe(escritas[0]?.where)).toContain('"avatar_uri" is null');
  });

  it('só adota job de sessão anônima, ainda solto e concluído', async () => {
    const { db, storage, selects } = ambiente([
      [{ id: PET_ID }],
      [{ id: JOB_ID, portraitUrl: RETRATO_ASSINADO }],
    ]);

    await new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID);

    const filtroDoJob = sqlDe(selects[1]);
    expect(filtroDoJob).toContain('"anon_session_id" is not null');
    expect(filtroDoJob).toContain('"pet_id" is null');
    expect(filtroDoJob).toContain('"requested_by" =');
    expect(filtroDoJob).toContain("->>'portraitUrl' is not null");
  });

  it('amarra o job ao pet — é isso que o tira da varredura que apaga geração anônima', async () => {
    const { db, storage, escritas } = ambiente([
      [{ id: PET_ID }],
      [{ id: JOB_ID, portraitUrl: RETRATO_ASSINADO }],
    ]);

    await new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID);

    expect(escritas[1]?.set?.petId).toBe(PET_ID);
    expect(sqlDe(escritas[1]?.where)).toContain('"pet_id" is null');
  });

  it('não escreve nada quando não há pet sem avatar', async () => {
    const { db, storage, escritas } = ambiente([[]]);

    await expect(
      new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID),
    ).resolves.toBeNull();
    expect(escritas).toHaveLength(0);
  });

  it('não escreve nada quando não há job anônimo para adotar', async () => {
    const { db, storage, escritas } = ambiente([[{ id: PET_ID }], []]);

    await expect(
      new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID),
    ).resolves.toBeNull();
    expect(escritas).toHaveLength(0);
  });

  it('serializa por tutor — as duas pontas da adoção podem chegar juntas', async () => {
    const { db, storage, execute } = ambiente([
      [{ id: PET_ID }],
      [{ id: JOB_ID, portraitUrl: RETRATO_ASSINADO }],
    ]);

    await new GenerationRepository(db, storage).adoptAnonymousPortrait(USER_ID);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(sqlDe(execute.mock.calls[0]?.[0])).toContain('pg_advisory_xact_lock');
  });
});

describe('GenerationRepository · job travado vira failed no teto (#506)', () => {
  const JOB_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27ad0';
  const FAILURE_REQUEST_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27ad1';

  type Escrita = { set?: Record<string, unknown>; where?: unknown };

  function ambiente(retornoDoUpdate: unknown[], retornoDoGet: unknown[]) {
    const escritas: Escrita[] = [];
    const updateChain = () => {
      const escrita: Escrita = {};
      escritas.push(escrita);
      const chain = {
        set: (set: Record<string, unknown>) => { escrita.set = set; return chain; },
        where: (where: unknown) => { escrita.where = where; return chain; },
        returning: async () => retornoDoUpdate,
      };
      return chain;
    };
    const selectChain = () => {
      const chain = {
        from: () => chain,
        where: () => chain,
        limit: () => chain,
        then: (resolve: (value: unknown[]) => unknown) => Promise.resolve(retornoDoGet).then(resolve),
      };
      return chain;
    };
    const db = {
      update: jest.fn(updateChain),
      select: jest.fn(selectChain),
    } as unknown as Database;
    const storage = new GcsStorage('nino-assets', 3600, {
      save: jest.fn(), download: jest.fn(), signedReadUrl: jest.fn(), delete: jest.fn(),
    });
    return { db, storage, escritas };
  }

  function sqlDe(node: unknown) {
    if (node === undefined) throw new Error('sem nó SQL para compilar');
    return new PgDialect().sqlToQuery(node as never);
  }

  it('a escrita é condicional a `status = processing` — a MESMA guarda de `takeNextQueued`, sem claim atômico entre instâncias (isso é a #509, não isto)', async () => {
    const { db, storage, escritas } = ambiente(
      [{ id: JOB_ID }],
      [{ id: JOB_ID, status: 'failed', error: 'generation_stalled', failureRequestId: FAILURE_REQUEST_ID }],
    );

    const healed = await new GenerationRepository(db, storage).markStalledAsFailed(JOB_ID, FAILURE_REQUEST_ID);

    const where = sqlDe(escritas[0]?.where);
    expect(where.sql).toContain('"status" =');
    expect(where.params).toContain('processing');
    expect(where.params).toContain(JOB_ID);
    expect(escritas[0]?.set).toMatchObject({
      status: 'failed',
      stage: null,
      error: 'generation_stalled',
      failureRequestId: FAILURE_REQUEST_ID,
    });
    expect(healed?.status).toBe('failed');
  });

  it('devolve null e NÃO lê de novo quando o processor real já tinha terminado — corrida perdida de propósito', async () => {
    const { db, storage, escritas } = ambiente([], []);

    const healed = await new GenerationRepository(db, storage).markStalledAsFailed(JOB_ID, FAILURE_REQUEST_ID);

    expect(healed).toBeNull();
    expect(escritas).toHaveLength(1);
    expect(db.select).not.toHaveBeenCalled();
  });
});

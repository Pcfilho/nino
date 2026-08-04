import { drizzle } from 'drizzle-orm/node-postgres';
import { PgDialect } from 'drizzle-orm/pg-core';

import type { Database } from '../../db/drizzle.module';
import { pets } from '../../db/schema/pets';
import { GcsStorage } from './cloud-storage';
import { GenerationRepository } from './generation.repository';
import type { GenerationQuotaWindow } from './generation-budget';

// Início da janela de contagem do dia (00:00 UTC) — igual ao que o repositório calculava
// internamente antes do #399 separar `since` do `limits`. Os specs fixam este instante para que o
// comportamento testado continue idêntico ao de antes da mudança de contrato.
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

// Hoisted (era local ao describe do #494) para o describe do set completo Pro (#111) reusar sem
// duplicar: os dois exercitam a mesma forma de `tx` fake, só com filas de `selectResults` diferentes.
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

/**
 * #494: o `skipReason` que acompanha `enqueued: 0`. A cerca aqui não pode se contentar em ver
 * "existe um campo motivo" — tem que provar que CADA motivo distinto sai de um `continue`/`break`
 * diferente do laço, e que quando dois ocorrem na MESMA chamada a prioridade certa vence (cota,
 * porque é a única saída em que esperar resolve). Um mock que sempre devolvesse o mesmo literal
 * apagaria o defeito que a issue existe para consertar — "tenta depois" e "nunca vai sair"
 * voltando a chegar iguais, só que com um campo a mais para mentir.
 */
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
      [{ id: 'existing-set-job' }], // o `existing` do laço encontra um set já criado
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
      [], // sem set existente
      [], // sem geração-fonte com consentimento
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
      [], // sem set existente — o teto é o que barra, não a dedupe
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    // sessionLimit=0: `sessionCount(0) >= sessionLimit` é verdade já no primeiro pet.
    const { jobs, skipReason } = await repo.createSignupMiniSetsWithinDailyLimits(
      'user-1', 0, quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
  });

  // A CERCA CENTRAL da prioridade: dois pets, dois motivos diferentes NA MESMA chamada. Uma
  // implementação ingênua que guardasse só "o último motivo visto", ou "o primeiro", devolveria
  // `already_delivered` aqui — e o cliente esperaria para sempre por um pet que nunca vai render
  // set porque a cota do dia (que SIM resolve amanhã) venceu num pet diferente do que já tinha set.
  it('pet-A já entregue + pet-B estourou cota, na mesma chamada → daily_quota vence', async () => {
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }], [{ count: 0 }],
      [
        { id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' },
        { id: 'pet-b', avatarUri: 'gs://nino-assets/jobs/b/portrait.png' },
      ],
      [{ id: 'existing-set-job' }], // pet-A: já tem set → continue
      [], // pet-B: sem set — mas sessionLimit=0 barra antes de chegar na fonte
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

/**
 * Set completo Pro (#111). A cerca de DINHEIRO aqui é a separação de balde: o lote pago vive em
 * `pro_full`, nunca em `regeneration` — o achado do Sherlock era exatamente que herdar o pool
 * compartilhado zeraria, num único dia, o orçamento que sustenta o mini-set de signup e a
 * aquisição anônima. Um mock que só verificasse "o job foi criado" apagaria esse defeito junto
 * com a dependência — por isso os testes abaixo inspecionam o `where` da query de agregação (o
 * mesmo padrão que a suíte do mini-set já usa para a foto-fonte), não só o resultado final.
 */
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
      [{ units: 0 }], // global
      [{ units: 0 }], // pro_full usage
      [{ id: 'pet-a', avatarUri: signedAvatar }], // eligiblePets
      [], // existing full-set job: nenhum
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

  // A CERCA de dinheiro: a query que soma o uso do balde Pro filtra por `pro_full`, nunca por
  // `regeneration`/`acquisition` — senão o lote pago contaria (ou seria contado) na régua ERRADA.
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

    // whereValues[0] = soma GLOBAL (sem filtro de balde, de propósito — ela soma TODOS os baldes).
    // whereValues[1] = soma do balde `pro_full`.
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
      [], // sem set existente
      [], // sem fonte consentida
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(GENEROUS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('no_consented_source');
  });

  /**
   * O teto que MORDE (achado do Sherlock): mesmo com o balde `pro_full` configurado, o headroom
   * reservado para aquisição/regeração some primeiro. `effectiveProFullLimit` = min(proFull,
   * global - acquisitionReserve - regeneration); aqui isso dá 0, então QUALQUER pet elegível é
   * barrado antes de tocar a fonte — a régua que protege o mini-set nunca é escrita por este lote.
   */
  it('sem headroom (global já reservado para aquisição/regeração) → daily_quota, sem custo', async () => {
    const APERTADOS_LIMITS = { global: 25, acquisitionReserve: 15, regeneration: 10, proFull: 20 };
    const tx = txWith([
      [{ units: 0 }], [{ units: 0 }],
      [{ id: 'pet-a', avatarUri: 'gs://nino-assets/jobs/a/portrait.png' }],
      [], // sem set existente — o teto barra antes da dedupe importar
    ]);
    const db = { transaction: (op: (v: typeof tx) => unknown) => op(tx) } as unknown as Database;
    const repo = new GenerationRepository(db, storageFake());

    const { jobs, skipReason } = await repo.createFullExpressionSetsWithinDailyLimits(
      'user-1', quotaWindow(APERTADOS_LIMITS),
    );

    expect(jobs).toHaveLength(0);
    expect(skipReason).toBe('daily_quota');
    // Nunca chegou a consultar (nem pagar) a fonte: só 4 selects rodaram (global, pro_full,
    // eligiblePets, existing) — nenhum quinto select para a foto-fonte.
    expect(tx.select).toHaveBeenCalledTimes(4);
  });

  it('respeita o teto GLOBAL mesmo com o balde pro_full livre', async () => {
    const tx = txWith([
      [{ units: 24 }], // global quase no teto
      [{ units: 0 }], // pro_full livre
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
  /**
   * As duas cercas do reclaim são condições SQL, então testá-las contra um fake que devolve o que
   * o teste espera não provaria nada. Aqui o objeto `where` que o código realmente monta é
   * COMPILADO para SQL pelo dialeto do Drizzle — sem banco — e o SQL INTEIRO é comparado.
   *
   * A comparação é do texto completo, e não `toContain` de fragmentos, por um motivo medido: com
   * fragmentos, trocar `and(...)` por `or(...)` PASSA — os três pedaços continuam presentes — e
   * `or` é a pior mutação possível aqui, porque reclamaria toda linha órfã da tabela para quem
   * chamasse. Fragmento prova presença; só o texto inteiro prova a estrutura.
   */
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
    // O reclaim não toca em storage; um duplo vazio basta e evita amarrar o teste ao adapter.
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
    // A janela precisa ser uma data recente, não o começo dos tempos: sem esta asserção, ignorar
    // `withinDays` passava despercebido.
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

  /**
   * `claimed: 0` sozinho é ambíguo — significa tanto "não havia nada" quanto "outra conta já
   * levou". `matched` é o que separa os dois casos e torna o segundo visível.
   */
  it('reporta matched > claimed quando a sessão existe mas já pertence a outra conta', async () => {
    const { repo } = repoWith([], 2);

    await expect(repo.reclaimAnonymousJobs('ladrao', 'sess-alheia', 30)).resolves.toEqual({
      claimed: 0,
      matched: 2,
    });
  });
});


describe('GenerationRepository isenção da segunda tentativa guiada (#361)', () => {
  /**
   * A isenção é decidida INTEIRAMENTE no servidor, a partir do rating já gravado. Se pudesse ser
   * pedida no corpo da requisição, bastaria mandar a flag para regerar de graça para sempre.
   * Estes testes fixam o que o servidor deriva; nenhum deles passa nada pelo `row`.
   */
  function repoQueDeriva(negatives: number, exemptions: number) {
    const inserted: Array<Record<string, unknown>> = [];
    const selectResults = [
      [{ count: 1 }], // já gerou antes → candidato a regeração
      [{ negatives, exemptions }], // deservesGuidedRetry
      [{ units: 0 }], // global
      [{ units: 99 }], // balde (regeração já estourada de propósito)
      [{ count: 0 }], // sessão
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

    // Passou mesmo com o balde de regeração em 99: a isenção dispensa o contador de regeração.
    expect(inserted[0]).toMatchObject({ budgetBucket: 'exempt' });
  });

  /**
   * Sem esta cerca, todo rating negativo abriria uma regeração grátis — bastaria continuar
   * avaliando mal para nunca pagar cota.
   */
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
  /**
   * O achado do review do #124: `anonSessionId` vem do CORPO da requisição. Quem o rotaciona a cada
   * chamada zerava o contador de sessão e o throttle de uma vez — e um único ator com token App
   * Check válido queimava o orçamento do dia inteiro, negando serviço a todo mundo.
   *
   * A asserção é sobre o SQL compilado do filtro de identidade, porque é ele que decide de quem é
   * a cota; um teste sobre o retorno do fake provaria o fake.
   */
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

    // O último `where` é o da contagem de sessão (identityFilter).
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
  /**
   * O Paulo bateu em "Limite de gerações atingido" na PRIMEIRA geração de teste do build 14: as
   * tentativas anteriores tinham falhado e mesmo assim consumiram o teto. Proteger o orçamento
   * contra dinheiro que nunca saiu é proteger nada, e o preço era testabilidade.
   *
   * A regra é sobre CUSTO REGISTRADO, não sobre estágio do pipeline — o que a torna estável quando
   * o pipeline ganhar passos novos. Por isso a asserção é sobre o SQL compilado.
   */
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

    // whereValues[1] é a soma GLOBAL, que é o teto que protege dinheiro.
    const somaGlobal = new PgDialect().sqlToQuery(whereValues[1] as never).sql;
    expect(somaGlobal).toContain("not (");
    expect(somaGlobal).toContain("\"status\" = 'failed'");
    expect(somaGlobal).toContain('"total_cost_usd" = 0');
  });

  /**
   * A ressalva de custo da issue: uma geração que já pagou a chamada do Gemini (~US$0,13) e quebrou
   * depois, no recorte ou no storage, custou de verdade. Perdoá-la seria abrir um caminho para
   * gastar sem contar. O `and` é o que garante isso — com `or`, toda falha seria perdoada.
   */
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

/**
 * A checagem barata existe para NÃO abrir a transação que toma o `pg_advisory_xact_lock(117)` — o
 * mesmo lock global do caminho de geração PAGA. O risco que ela cria é divergir da transação:
 * barata mais ESTRITA que a real faz o presente de signup parar de sair, e o sintoma ("o mini-set
 * não veio") fica longe da causa. Mock não pega divergência de SQL; só SQL compilado pega.
 *
 * Por isso a cerca compara o TEXTO e os PARÂMETROS que os dois caminhos emitem, pelo dialeto do
 * Drizzle e sem Postgres. Mutação provada: trocar `isNotNull(pets.avatarUri)` por `isNull(...)` em
 * UM dos lados derruba a primeira cerca; trocar nos DOIS lados derruba a segunda, que fixa qual é
 * a regra — sem ela, dois caminhos igualmente errados passariam de mãos dadas.
 */
describe('GenerationRepository curto-circuito do mini-set (#495)', () => {
  const USER_ID = '018f47e2-7d9a-7f21-a506-4b6be6f27ac4';

  type Filtro = { from?: unknown; on?: unknown; where?: unknown };

  /**
   * Captura, por query, a tabela do `from`, o `on` do join e o `where` — que é onde mora o
   * predicado de elegibilidade. `leftJoin` entra junto de propósito: sem ele, trocar o join por
   * `leftJoin` (mutação que faria a checagem devolver `true` para pet de qualquer tutor) derrubava
   * a cerca por `TypeError`, e erro ilegível esconde qual invariante quebrou.
   */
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
    // `sqlToQuery(undefined)` estoura em `toQuery` — ilegível justamente quando a cerca mais
    // precisa explicar o que sumiu (um `where` que deixou de existir, por exemplo).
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

    // Selecionada por IDENTIDADE da tabela, não por "é a única com join" nem por posição no
    // `Promise.all`: as duas alternativas acoplam esta cerca à forma das OUTRAS queries, e um dia
    // uma delas ganha um join e a cerca acusa um defeito que não existe.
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
    // Comparar só os nós `where`/`on` apaga dimensões que são a promessa literal da issue: o
    // `.limit(1)` (o que torna a checagem BARATA — sem ele vira varredura de todos os pets do
    // tutor) e o tipo do join (com `leftJoin`, todo pet do banco casaria e o curto-circuito nunca
    // dispararia). Aqui a query é compilada INTEIRA, pelo Drizzle de verdade sobre um pool falso —
    // sem Postgres — e a asserção falha com diff de texto, não com `TypeError`.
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
    // O critério de aceite da issue. Se algum dia esta checagem virar transacional, ela deixa de
    // ser um atalho: passa a disputar exatamente o lock de que estava fugindo.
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

/**
 * A adoção do retrato anônimo (#522).
 *
 * O defeito medido no device: o tutor gera o cartoon sem conta, cria a conta, e o pet nasce sem
 * retrato — o RG PET mostra o mascote e "RG e cards do pet" não abre. O que faltava era alguém
 * escrever `pets.avatar_uri` com a referência do job reclamado.
 *
 * Esta cerca compara o SQL COMPILADO, pelo dialeto do Drizzle e sem Postgres, porque as três
 * decisões que essa correção precisa acertar são todas predicado: qual pet recebe, qual job vale, e
 * o que o UPDATE se recusa a sobrescrever. Um dublê de repositório devolvendo string fixa apagaria
 * exatamente isso.
 */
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

    // Gravar a URL assinada quebraria a imagem no vencimento do TTL E tiraria o job do alcance da
    // exclusão por titular, que casa `pets.avatar_uri` com `result->>'portraitUrl'` cru.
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
    // A guarda no UPDATE não é redundância: entre o SELECT e ele cabe uma chamada concorrente
    // (`POST /pets` e o signup-mini-set podem estar em voo juntos), e sobrescrever avatar é apagar
    // escolha do tutor.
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
    // `returning: []` reproduz o Postgres de verdade quando o WHERE não casa nenhuma linha (job já
    // não está mais `processing`): 0 linhas afetadas. Sem a guarda condicional, este UPDATE
    // sobrescreveria um `done`/`failed` que o processor real já tinha gravado.
    const { db, storage, escritas } = ambiente([], []);

    const healed = await new GenerationRepository(db, storage).markStalledAsFailed(JOB_ID, FAILURE_REQUEST_ID);

    expect(healed).toBeNull();
    expect(escritas).toHaveLength(1);
    expect(db.select).not.toHaveBeenCalled();
  });
});

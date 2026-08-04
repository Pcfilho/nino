import type { ConfigService } from '@nestjs/config';

import { InMemoryStorage, isJobInputStorageRef, type StoragePort } from '../generation/storage.port';
import type { StorageDeletionReason, StorageDeletionRow } from '../../db/schema/storage-deletions';
import type { StorageDeletionRepository } from './storage-deletion.repository';
import { StorageSweepService } from './storage-sweep.service';

/** Job como o banco o guarda, no que a retenção precisa enxergar. */
type FakeJob = {
  id: string;
  requestedBy: string | null;
  petId: string | null;
  createdAt: Date;
  updatedAt: Date;
  status: string;
  inputPhotoRef: string;
  portraitUrl?: string;
  inputDiscardedAt: Date | null;
};

/**
 * Fake in-memory do outbox `storage_deletions`.
 *
 * Ele reproduz os PREDICADOS do repositório real, não só a forma dos métodos: o claim que
 * incrementa a tentativa, o backoff exponencial sobre `last_attempt_at`, a unicidade por `ref`, e
 * as três condições que decidem se uma geração anônima morre. Um fake que só devolve o que o teste
 * espera prova o fake, não o código — e as condições abaixo são as que decidem se o dado de um
 * cliente vive ou morre, então elas precisam existir aqui de verdade.
 *
 * O que este fake NÃO cobre continua sendo o SQL: `for update skip locked`, a transação e a
 * unicidade do índice só existem no Postgres. Ver a ressalva no PR.
 */
class FakeStorageDeletionRepository {
  rows: StorageDeletionRow[] = [];
  failures: Array<{ ref: string; error: string }> = [];
  jobs: FakeJob[] = [];
  /** `pets.avatar_uri` de pets vivos — a cerca que impede apagar avatar de quem converteu. */
  liveAvatarRefs = new Set<string>();
  now = () => new Date();
  private nextId = 0;

  async schedule(refs: readonly string[], reason: StorageDeletionReason): Promise<number> {
    let inserted = 0;
    for (const ref of new Set(refs.filter(Boolean))) {
      // Unicidade por ref: reagendar o mesmo objeto não cria linha nova.
      if (this.rows.some((row) => row.ref === ref)) continue;
      this.rows.push({
        id: `row-${this.nextId++}`,
        ref,
        reason,
        attempts: 0,
        lastError: null,
        createdAt: this.now(),
        lastAttemptAt: null,
      });
      inserted += 1;
    }
    return inserted;
  }

  seedJob(job: Partial<FakeJob> & Pick<FakeJob, 'id'>): FakeJob {
    const full: FakeJob = {
      requestedBy: null,
      petId: null,
      createdAt: this.now(),
      updatedAt: this.now(),
      status: 'done',
      inputPhotoRef: `memory://nino/jobs/${job.id}/input`,
      inputDiscardedAt: null,
      ...job,
    };
    this.jobs.push(full);
    return full;
  }

  async claimBatch(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    const now = this.now().getTime();
    const eligible = this.rows
      .filter((row) => row.attempts < maxAttempts)
      .filter((row) => {
        if (!row.lastAttemptAt) return true;
        const backoffMs = Math.pow(4, row.attempts) * 60_000;
        return row.lastAttemptAt.getTime() < now - backoffMs;
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit);
    // A tentativa é contada NO CLAIM, como no repositório real.
    for (const row of eligible) {
      row.attempts += 1;
      row.lastAttemptAt = this.now();
    }
    return eligible.map((row) => ({ ...row }));
  }

  async clear(refs: readonly string[]): Promise<void> {
    const targets = new Set(refs);
    this.rows = this.rows.filter((row) => !targets.has(row.ref));
  }

  async recordFailure(ref: string, error: string): Promise<void> {
    this.failures.push({ ref, error });
    const row = this.rows.find((r) => r.ref === ref);
    // Não incrementa: o claim já contou.
    if (row) row.lastError = error;
  }

  async peekPending(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    return this.rows.filter((row) => row.attempts < maxAttempts).slice(0, limit).map((row) => ({ ...row }));
  }

  async countExhausted(maxAttempts: number): Promise<number> {
    return this.rows.filter((row) => row.attempts >= maxAttempts).length;
  }

  async expireConsumedInputs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    const due = this.jobs
      .filter((job) => ['done', 'failed'].includes(job.status))
      .filter((job) => job.inputDiscardedAt === null)
      .filter((job) => job.updatedAt < olderThan)
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
      .slice(0, limit);
    if (!due.length) return { refs: [], jobs: 0 };

    const refs = due
      .filter((job) => isJobInputStorageRef(job.inputPhotoRef, job.id))
      .map((job) => job.inputPhotoRef);
    await this.schedule(refs, 'generation_input_consumed');
    for (const job of due) job.inputDiscardedAt = this.now();
    return { refs, jobs: due.length };
  }

  async expireAnonymousJobs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    const due = this.jobs
      .filter((job) => job.requestedBy === null)
      .filter((job) => job.petId === null)
      .filter((job) => job.createdAt < olderThan)
      // Pet vivo ainda aponta para este retrato ⇒ não é órfão, é avatar de cliente.
      .filter((job) => !(job.portraitUrl && this.liveAvatarRefs.has(job.portraitUrl)))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit);
    if (!due.length) return { refs: [], jobs: 0 };

    const refs = new Set<string>();
    for (const job of due) {
      if (isJobInputStorageRef(job.inputPhotoRef, job.id)) refs.add(job.inputPhotoRef);
      if (job.portraitUrl) refs.add(job.portraitUrl);
    }
    this.jobs = this.jobs.filter((job) => !due.includes(job));
    const scheduled = [...refs];
    await this.schedule(scheduled, 'anonymous_job_expired');
    return { refs: scheduled, jobs: due.length };
  }
}

/**
 * Storage que delega tudo ao real e só sabota o `delete` de refs escolhidas.
 *
 * Implementa a interface por composição em vez de espalhar a instância (`{...storage}`): spread de
 * instância de classe copia só propriedade própria, então os métodos do protótipo (`owns`, `read`,
 * `put`) sumiriam e o teste passaria por acidente, quebrando com "is not a function" no dia em que
 * a varredura chamasse qualquer outro método.
 */
class FlakyStorage implements StoragePort {
  constructor(
    private readonly inner: InMemoryStorage,
    private readonly failing: ReadonlySet<string>,
    private readonly error = '503 do bucket',
  ) {}
  put(key: string, bytes: Buffer, contentType: string): Promise<string> {
    return this.inner.put(key, bytes, contentType);
  }
  read(ref: string) {
    return this.inner.read(ref);
  }
  deliveryUrl(ref: string) {
    return this.inner.deliveryUrl(ref);
  }
  canonicalRef(ref: string) {
    return this.inner.canonicalRef(ref);
  }
  owns(ref: string) {
    return this.inner.owns(ref);
  }
  async delete(ref: string): Promise<void> {
    if (this.failing.has(ref)) throw new Error(this.error);
    await this.inner.delete(ref);
  }
}

/** ConfigService real só precisa de `.get(key, default)` — objeto plano cobre isso. */
function fakeConfig(values: Record<string, number> = {}): ConfigService {
  return { get: (key: string, def?: number) => values[key] ?? def } as unknown as ConfigService;
}

function service(repo: FakeStorageDeletionRepository, storage: StoragePort, values?: Record<string, number>) {
  return new StorageSweepService(
    repo as unknown as StorageDeletionRepository,
    fakeConfig(values),
    storage,
  );
}

const DIAS = 24 * 60 * 60 * 1000;

describe('StorageSweepService', () => {
  it('drena a fila: refs agendadas somem do bucket e saem do outbox, deleted conta certo', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const a = await storage.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const b = await storage.put('jobs/b/heroi.png', Buffer.from('b'), 'image/png');
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([a, b], 'account_deleted');

    const report = await service(repo, storage).sweep();

    expect(report.deleted).toBe(2);
    expect(report.failed).toBe(0);
    expect(report.exhausted).toBe(0);
    await expect(storage.read(a)).rejects.toThrow('storage object not found');
    await expect(storage.read(b)).rejects.toThrow('storage object not found');
    expect(repo.rows).toEqual([]);
  });

  it('objeto que falha ao apagar não sai do outbox, failed soma e a falha fica registrada', async () => {
    const inner = new InMemoryStorage('memory://nino');
    const ok = await inner.put('jobs/a/heroi.png', Buffer.from('ok'), 'image/png');
    const stubborn = await inner.put('jobs/b/heroi.png', Buffer.from('teimoso'), 'image/png');
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([ok, stubborn], 'account_deleted');

    const report = await service(repo, new FlakyStorage(inner, new Set([stubborn]))).sweep();

    expect(report.deleted).toBe(1);
    expect(report.failed).toBe(1);
    expect(repo.rows.map((row) => row.ref)).toEqual([stubborn]);
    expect(repo.failures).toEqual([{ ref: stubborn, error: '503 do bucket' }]);
  });

  /**
   * Ref que o adapter não endereça significa objeto VIVO no bucket. Contá-la em `deleted` seria a
   * pior mentira possível numa rota de compliance — o número diria que o arquivo sumiu enquanto
   * ele continua lá; e tirá-la do outbox apagaria o último rastro dele.
   */
  it('ref que o adapter não endereça NÃO conta como deleted e NÃO sai do outbox', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheia = 'https://outro-bucket/imagem.png';
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([alheia], 'account_deleted');

    const report = await service(repo, storage).sweep();

    expect(report.deleted).toBe(0);
    expect(report.unaddressable).toBe(1);
    expect(repo.rows.map((row) => row.ref)).toEqual([alheia]);
    expect(repo.rows[0]!.attempts).toBe(1);
  });

  /**
   * Regressão do defeito mais caro desta fatia: sem backoff, uma indisponibilidade curta do bucket
   * esgotava a fila inteira. Cada passada queimava uma tentativa de cada ref, e como o Cloud Run
   * Job re-tenta task em falha, uma única janela de agendamento bastava para aposentar tudo — o
   * objeto seguia vivo no bucket e nunca mais era tentado.
   */
  it('backoff: ref que acabou de falhar não é reivindicada de novo na passada seguinte', async () => {
    const inner = new InMemoryStorage('memory://nino');
    const teimosa = await inner.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const storage = new FlakyStorage(inner, new Set([teimosa]));
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([teimosa], 'account_deleted');

    const primeira = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();
    const segunda = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();

    expect(primeira.failed).toBe(1);
    // A segunda passada, imediatamente depois, não toca na ref: o backoff ainda não venceu.
    expect(segunda.failed).toBe(0);
    expect(repo.rows[0]!.attempts).toBe(1);
  });

  it('depois do backoff vencer, a ref volta a ser tentada', async () => {
    const inner = new InMemoryStorage('memory://nino');
    const teimosa = await inner.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const storage = new FlakyStorage(inner, new Set([teimosa]));
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([teimosa], 'account_deleted');

    await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();
    // Uma hora depois: passou de sobra do 4^1 = 4 minutos devidos à segunda tentativa.
    repo.now = () => new Date(Date.now() + 60 * 60 * 1000);
    const depois = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();

    expect(depois.failed).toBe(1);
    expect(repo.rows[0]!.attempts).toBe(2);
  });

  /**
   * `exhausted` é delta, não total. Um total faria toda execução seguinte sair com código 1 para
   * sempre depois da primeira desistência — e alarme que nunca desliga deixa de ser alarme.
   */
  it('exhausted conta só quem desistiu NESTA passada; o total acumulado vai à parte', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheia = 'https://outro-bucket/imagem.png';
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([alheia], 'account_deleted');

    const primeira = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 1 }).sweep();
    const segunda = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 1 }).sweep();

    expect(primeira.exhausted).toBe(1);
    expect(primeira.exhaustedTotal).toBe(1);
    // Ninguém desistiu de novo, mas a ref continua lá — e continua visível no total.
    expect(segunda.exhausted).toBe(0);
    expect(segunda.exhaustedTotal).toBe(1);
    expect(repo.rows.map((row) => row.ref)).toEqual([alheia]);
  });

  /**
   * A expiração enfileira várias refs por job (input + retrato), então um único lote de drenagem
   * esvazia menos do que a expiração encheu. Sem o laço, a fila cresceria para sempre mesmo com a
   * varredura rodando.
   */
  it('drena em vários lotes até a fila acabar, mesmo com lote menor que a fila', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const repo = new FakeStorageDeletionRepository();
    const refs: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      refs.push(await storage.put(`jobs/${i}/heroi.png`, Buffer.from(`${i}`), 'image/png'));
    }
    await repo.schedule(refs, 'account_deleted');

    const report = await service(repo, storage, { STORAGE_SWEEP_BATCH_SIZE: 2 }).sweep();

    expect(report.deleted).toBe(5);
    expect(repo.rows).toEqual([]);
  });

  it('expira geração anônima vencida: refs agendadas e a linha do job some', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/x/heroi.png', Buffer.from('x'), 'image/png');
    const input = await storage.put('jobs/x/input', Buffer.from('foto'), 'image/jpeg');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({
      id: 'x',
      createdAt: new Date(Date.now() - 31 * DIAS),
      inputPhotoRef: input,
      portraitUrl: cartoon,
    });
    repo.seedJob({ id: 'y', createdAt: new Date(Date.now() - 5 * DIAS), portraitUrl: 'jobs/y/heroi.png' });

    const report = await service(repo, storage, { ANONYMOUS_GENERATION_RETENTION_DAYS: 30 }).sweep();

    expect(report.anonymousJobsExpired).toBe(1);
    expect(report.deleted).toBe(2);
    await expect(storage.read(cartoon)).rejects.toThrow('storage object not found');
    await expect(storage.read(input)).rejects.toThrow('storage object not found');
    expect(repo.jobs.map((job) => job.id)).toEqual(['y']);
  });

  /**
   * A cerca que impede perda silenciosa de dado de cliente.
   *
   * `requested_by IS NULL` NÃO significa "não converteu": o backfill que o ADR 0003 promete
   * ("reclamado depois") ainda não existe (#366), então um job anônimo continua anônimo mesmo
   * depois de o dono virar usuário. No dia em que o onboarding gravar o retrato como avatar do
   * pet — que é o desenho previsto — sem esta cerca a varredura apagaria o avatar do cliente 30
   * dias depois do cadastro, em silêncio e sem volta.
   */
  it('NÃO expira job anônimo cujo retrato ainda é avatar de um pet vivo', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const cartoon = await storage.put('jobs/z/heroi.png', Buffer.from('z'), 'image/png');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({ id: 'z', createdAt: new Date(Date.now() - 90 * DIAS), portraitUrl: cartoon });
    repo.liveAvatarRefs.add(cartoon);

    const report = await service(repo, storage, { ANONYMOUS_GENERATION_RETENTION_DAYS: 30 }).sweep();

    expect(report.anonymousJobsExpired).toBe(0);
    expect(report.deleted).toBe(0);
    await expect(storage.read(cartoon)).resolves.toBeDefined();
    expect(repo.jobs.map((job) => job.id)).toEqual(['z']);
  });

  /**
   * Critério 2 da #392: a foto ORIGINAL é o item de maior risco e menor valor — depois do cartoon
   * pronto ela não serve para mais nada, e pode conter outras pessoas e a geolocalização da casa
   * do usuário no EXIF. O teto de 7 dias é só a janela para reprocessar uma falha.
   */
  it('descarta a foto original de job concluído depois do teto, inclusive de usuário logado', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const antiga = await storage.put('jobs/a/input', Buffer.from('foto'), 'image/jpeg');
    const recente = await storage.put('jobs/b/input', Buffer.from('foto'), 'image/jpeg');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({
      id: 'a',
      requestedBy: 'user-1',
      petId: 'pet-1',
      updatedAt: new Date(Date.now() - 8 * DIAS),
      inputPhotoRef: antiga,
    });
    repo.seedJob({
      id: 'b',
      requestedBy: 'user-1',
      petId: 'pet-1',
      updatedAt: new Date(Date.now() - 1 * DIAS),
      inputPhotoRef: recente,
    });

    const report = await service(repo, storage, { GENERATION_INPUT_RETENTION_DAYS: 7 }).sweep();

    expect(report.consumedInputsExpired).toBe(1);
    await expect(storage.read(antiga)).rejects.toThrow('storage object not found');
    // Ainda dentro da janela de reprocessamento: a foto continua lá.
    await expect(storage.read(recente)).resolves.toBeDefined();
  });

  it('não descarta a foto original de job ainda em andamento', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const emCurso = await storage.put('jobs/c/input', Buffer.from('foto'), 'image/jpeg');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({
      id: 'c',
      status: 'processing',
      updatedAt: new Date(Date.now() - 30 * DIAS),
      inputPhotoRef: emCurso,
    });

    const report = await service(repo, storage, { GENERATION_INPUT_RETENTION_DAYS: 7 }).sweep();

    expect(report.consumedInputsExpired).toBe(0);
    await expect(storage.read(emCurso)).resolves.toBeDefined();
  });

  /**
   * `input_photo_ref` vem do corpo do enqueue. Sem esta cerca, enfileirar um job apontando para o
   * anexo médico de outro tutor faria a varredura apagá-lo — o mesmo furo que a parte 1 fechou na
   * exclusão de conta.
   */
  it('não apaga input que não é o objeto que o servidor gravou para aquele job', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheio = await storage.put('medical-records/pet-da-vitima/laudo.pdf', Buffer.from('x'), 'application/pdf');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({ id: 'd', updatedAt: new Date(Date.now() - 30 * DIAS), inputPhotoRef: alheio });

    const report = await service(repo, storage, { GENERATION_INPUT_RETENTION_DAYS: 7 }).sweep();

    // O job é dado como resolvido (não volta toda passada), mas o objeto alheio continua intacto.
    expect(report.consumedInputsExpired).toBe(1);
    expect(report.deleted).toBe(0);
    await expect(storage.read(alheio)).resolves.toBeDefined();
  });

  it('passada sem nada a fazer devolve zeros e não explode', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const repo = new FakeStorageDeletionRepository();

    const report = await service(repo, storage).sweep();

    expect(report).toEqual({
      deleted: 0,
      failed: 0,
      unaddressable: 0,
      exhausted: 0,
      exhaustedTotal: 0,
      anonymousJobsExpired: 0,
      consumedInputsExpired: 0,
      dryRun: false,
    });
  });
});

describe('StorageSweepService ensaio (--dry-run, #422)', () => {
  /**
   * A primeira execução real desta varredura em produção apaga dado de usuário e não tem desfazer.
   * Ligar um agendador no escuro seria descobrir o alcance dela pelo pior caminho possível.
   */
  it('não apaga nada nem gasta tentativa, e lista o que sairia', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const vivo = await storage.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([vivo], 'account_deleted');

    const report = await service(repo, storage).preview();

    expect(report.dryRun).toBe(true);
    expect(report.pending).toEqual([vivo]);
    expect(report.deleted).toBe(0);
    // O objeto continua no bucket e a linha continua na fila, com a tentativa INTACTA: olhar a
    // fila não pode gastar a cota de tentativas dela.
    await expect(storage.read(vivo)).resolves.toBeDefined();
    expect(repo.rows[0]!.attempts).toBe(0);
  });

  it('separa no ensaio o que o adapter não endereça', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule(['https://outro-bucket/imagem.png'], 'account_deleted');

    const report = await service(repo, storage).preview();

    expect(report.pending).toEqual([]);
    expect(report.unaddressable).toBe(1);
    expect(repo.rows[0]!.attempts).toBe(0);
  });
});

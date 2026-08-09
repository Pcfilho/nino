import type { ConfigService } from '@nestjs/config';

import { InMemoryStorage, isJobInputStorageRef, type StoragePort } from '../generation/storage.port';
import type { StorageDeletionReason, StorageDeletionRow } from '../../db/schema/storage-deletions';
import type { StorageDeletionRepository } from './storage-deletion.repository';
import { StorageSweepService } from './storage-sweep.service';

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

class FakeStorageDeletionRepository {
  rows: StorageDeletionRow[] = [];
  failures: Array<{ ref: string; error: string }> = [];
  jobs: FakeJob[] = [];
  liveAvatarRefs = new Set<string>();
  now = () => new Date();
  private nextId = 0;

  async schedule(refs: readonly string[], reason: StorageDeletionReason): Promise<number> {
    let inserted = 0;
    for (const ref of new Set(refs.filter(Boolean))) {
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

  it('backoff: ref que acabou de falhar não é reivindicada de novo na passada seguinte', async () => {
    const inner = new InMemoryStorage('memory://nino');
    const teimosa = await inner.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const storage = new FlakyStorage(inner, new Set([teimosa]));
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([teimosa], 'account_deleted');

    const primeira = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();
    const segunda = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();

    expect(primeira.failed).toBe(1);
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
    repo.now = () => new Date(Date.now() + 60 * 60 * 1000);
    const depois = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 5 }).sweep();

    expect(depois.failed).toBe(1);
    expect(repo.rows[0]!.attempts).toBe(2);
  });

  it('exhausted conta só quem desistiu NESTA passada; o total acumulado vai à parte', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheia = 'https://outro-bucket/imagem.png';
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([alheia], 'account_deleted');

    const primeira = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 1 }).sweep();
    const segunda = await service(repo, storage, { STORAGE_SWEEP_MAX_ATTEMPTS: 1 }).sweep();

    expect(primeira.exhausted).toBe(1);
    expect(primeira.exhaustedTotal).toBe(1);
    expect(segunda.exhausted).toBe(0);
    expect(segunda.exhaustedTotal).toBe(1);
    expect(repo.rows.map((row) => row.ref)).toEqual([alheia]);
  });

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

  it('não apaga input que não é o objeto que o servidor gravou para aquele job', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const alheio = await storage.put('medical-records/pet-da-vitima/laudo.pdf', Buffer.from('x'), 'application/pdf');
    const repo = new FakeStorageDeletionRepository();
    repo.seedJob({ id: 'd', updatedAt: new Date(Date.now() - 30 * DIAS), inputPhotoRef: alheio });

    const report = await service(repo, storage, { GENERATION_INPUT_RETENTION_DAYS: 7 }).sweep();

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
  it('não apaga nada nem gasta tentativa, e lista o que sairia', async () => {
    const storage = new InMemoryStorage('memory://nino');
    const vivo = await storage.put('jobs/a/heroi.png', Buffer.from('a'), 'image/png');
    const repo = new FakeStorageDeletionRepository();
    await repo.schedule([vivo], 'account_deleted');

    const report = await service(repo, storage).preview();

    expect(report.dryRun).toBe(true);
    expect(report.pending).toEqual([vivo]);
    expect(report.deleted).toBe(0);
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

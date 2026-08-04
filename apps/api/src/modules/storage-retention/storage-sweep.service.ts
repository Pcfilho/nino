import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { STORAGE, type StoragePort } from '../generation/storage.port';
import { StorageDeletionRepository } from './storage-deletion.repository';

export interface StorageSweepReport {
  /** Objetos que SAÍRAM do bucket nesta passada. Só conta exclusão confirmada. */
  deleted: number;
  /** Tentativas que falharam e continuam na fila. */
  failed: number;
  /**
   * Refs que este adapter não sabe endereçar. Ficam na fila somando tentativa até virarem
   * `exhausted` — de propósito. Contá-las como `deleted` produziria a pior mentira possível numa
   * rota de compliance: o número diria que o objeto sumiu quando ele segue no bucket.
   */
  unaddressable: number;
  /**
   * Refs que desistiram NESTA passada. É delta, não total: um total vira alarme que nunca desliga
   * depois da primeira desistência, e alarme que nunca desliga deixa de ser alarme.
   */
  exhausted: number;
  /** Total acumulado de refs desistidas na tabela — contexto para quem for investigar. */
  exhaustedTotal: number;
  /** Gerações anônimas que venceram o prazo e foram removidas nesta passada. */
  anonymousJobsExpired: number;
  /** Jobs cuja foto ORIGINAL foi descartada por já ter sido consumida. */
  consumedInputsExpired: number;
  /** `true` quando nada foi tocado — nem bucket, nem banco. Ver `preview()`. */
  dryRun: boolean;
}

/** Teto de lotes por passada: a fila pode ser maior que um lote, mas a passada não pode ser eterna. */
const MAX_DRAIN_BATCHES = 20;

/**
 * A varredura que fecha o ciclo da #392.
 *
 * Ela existe por dois motivos que são o mesmo motivo. Primeiro: como o objeto só é apagado DEPOIS
 * do commit, uma falha entre os dois deixa órfão — e órfão sem coletor é vazamento permanente, o
 * que anularia a troca que fizemos ao inverter a ordem. Segundo: a geração ANÔNIMA do funil
 * aha-first acontece antes do signup, então existe dado sem dono, sem conta para excluir e sem
 * titular que possa pedir eliminação. Prazo é a única proteção possível ali.
 */
@Injectable()
export class StorageSweepService {
  private readonly logger = new Logger(StorageSweepService.name);

  constructor(
    private readonly repo: StorageDeletionRepository,
    private readonly config: ConfigService,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  /**
   * Ensaio: mostra o que a varredura FARIA, sem apagar objeto nem mexer no banco.
   *
   * Existe porque a primeira execução real desta varredura em produção apaga dado de usuário e não
   * tem desfazer. Ligar um agendador direto no escuro (#422) seria descobrir o alcance dela pelo
   * pior caminho possível — e a #392 inteira nasceu de uma ordem de exclusão que destruía dado
   * quando algo dava errado. Um número olhado antes é o que separa "a varredura funciona" de "a
   * varredura funcionou como eu imaginava".
   *
   * O que ele NÃO cobre, e é honesto dizer: a expiração de geração anônima e o descarte da foto
   * original acontecem DENTRO de transações que também agendam e apagam linhas. Simulá-las exigiria
   * duplicar o SQL, e SQL duplicado mente com o tempo. Então o ensaio mostra o que já está na fila
   * — que é o que efetivamente sai do bucket na próxima passada — e reporta a expiração como zero.
   */
  async preview(): Promise<StorageSweepReport & { pending: string[] }> {
    const maxAttempts = this.maxAttempts();
    const rows = await this.repo.peekPending(this.batchSize(), maxAttempts);
    let unaddressable = 0;
    const pending: string[] = [];
    for (const row of rows) {
      if (this.storage.canonicalRef(row.ref)) pending.push(row.ref);
      else unaddressable += 1;
    }
    const exhaustedTotal = await this.repo.countExhausted(maxAttempts);
    return {
      deleted: 0,
      failed: 0,
      unaddressable,
      exhausted: 0,
      exhaustedTotal,
      anonymousJobsExpired: 0,
      consumedInputsExpired: 0,
      dryRun: true,
      pending,
    };
  }

  async sweep(): Promise<StorageSweepReport> {
    // Agendar antes de drenar para que o que vencer hoje já saia nesta mesma passada.
    const consumedInputsExpired = await this.expireConsumedInputs();
    const anonymousJobsExpired = await this.expireAnonymousJobs();
    const { deleted, failed, unaddressable, exhausted } = await this.drain();
    const exhaustedTotal = await this.repo.countExhausted(this.maxAttempts());

    if (exhausted > 0) {
      // Não é ruído: cada uma destas é um objeto que deveria ter morrido e não morreu.
      this.logger.error(
        { exhausted, exhaustedTotal },
        'refs de storage esgotaram as tentativas e seguem no bucket — exigem intervenção',
      );
    }
    if (unaddressable > 0) {
      this.logger.warn(
        { unaddressable, adapter: this.storage.constructor.name },
        'refs que o adapter atual não endereça — objetos NÃO foram apagados',
      );
    }
    this.logger.log(
      {
        deleted,
        failed,
        unaddressable,
        exhausted,
        exhaustedTotal,
        anonymousJobsExpired,
        consumedInputsExpired,
      },
      'storage sweep concluída',
    );
    return {
      deleted,
      failed,
      unaddressable,
      exhausted,
      exhaustedTotal,
      anonymousJobsExpired,
      consumedInputsExpired,
      dryRun: false,
    };
  }

  private async expireConsumedInputs(): Promise<number> {
    const days = this.config.get<number>('GENERATION_INPUT_RETENTION_DAYS', 7);
    const olderThan = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const { jobs } = await this.repo.expireConsumedInputs(olderThan, this.expiryBatchSize());
    return jobs;
  }

  private async expireAnonymousJobs(): Promise<number> {
    const days = this.config.get<number>('ANONYMOUS_GENERATION_RETENTION_DAYS', 30);
    const olderThan = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const { jobs } = await this.repo.expireAnonymousJobs(olderThan, this.expiryBatchSize());
    return jobs;
  }

  /**
   * Drena em lotes até a fila acabar.
   *
   * Uma passada só de expiração enfileira várias refs por job (input + retrato + busto + set), então
   * um único lote de drenagem esvazia menos do que a expiração encheu — em regime a fila cresceria
   * para sempre, mesmo com a varredura rodando de hora em hora.
   */
  private async drain(): Promise<{
    deleted: number;
    failed: number;
    unaddressable: number;
    exhausted: number;
  }> {
    const maxAttempts = this.maxAttempts();
    let deletedCount = 0;
    let failed = 0;
    let unaddressable = 0;
    let exhausted = 0;

    for (let batch = 0; batch < MAX_DRAIN_BATCHES; batch += 1) {
      const rows = await this.repo.claimBatch(this.batchSize(), maxAttempts);
      if (!rows.length) break;
      const deleted: string[] = [];

      for (const row of rows) {
        // `attempts` já vem incrementado pelo claim: se esta tentativa falhar e ela era a última,
        // a ref desiste agora — é isso que o alarme precisa contar.
        const lastChance = row.attempts >= maxAttempts;
        const ref = this.storage.canonicalRef(row.ref);
        if (!ref) {
          // O adapter atual não sabe endereçar este objeto (bucket trocado, ref de outra origem).
          // NÃO tirar da fila e NÃO contar como apagado: ele continua no bucket, e sumir da fila
          // seria apagar o último rastro de um objeto que deveria ter morrido.
          unaddressable += 1;
          if (lastChance) exhausted += 1;
          await this.repo.recordFailure(row.ref, 'ref fora do adapter de storage atual');
          continue;
        }
        try {
          await this.storage.delete(ref);
          deleted.push(row.ref);
        } catch (error) {
          failed += 1;
          if (lastChance) exhausted += 1;
          await this.repo.recordFailure(
            row.ref,
            error instanceof Error ? error.message : String(error),
          );
        }
      }

      await this.repo.clear(deleted);
      deletedCount += deleted.length;
      if (rows.length < this.batchSize()) break;
    }

    return { deleted: deletedCount, failed, unaddressable, exhausted };
  }

  private batchSize(): number {
    return this.config.get<number>('STORAGE_SWEEP_BATCH_SIZE', 200);
  }

  /** Menor que o lote de drenagem de propósito: cada job expirado vira várias refs na fila. */
  private expiryBatchSize(): number {
    return this.config.get<number>('STORAGE_SWEEP_EXPIRY_BATCH_SIZE', 50);
  }

  private maxAttempts(): number {
    return this.config.get<number>('STORAGE_SWEEP_MAX_ATTEMPTS', 5);
  }
}

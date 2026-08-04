import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { genId } from '@nino/shared';

import { DRIZZLE, type Database } from '../../db/drizzle.module';
import { generationJobs } from '../../db/schema/generation-jobs';
import { pets } from '../../db/schema/pets';
import { isJobInputStorageRef } from '../generation/storage.port';
import {
  storageDeletions,
  type StorageDeletionReason,
  type StorageDeletionRow,
} from '../../db/schema/storage-deletions';

/** Um job na janela de expiração, com o que basta para saber o que apagar. */
type ExpiringJob = {
  id: string;
  inputPhotoRef: string;
  result: { portraitUrl: string; portraits?: { url: string }[]; bustUrl?: string } | null;
};

/**
 * Acesso ao outbox `storage_deletions` (#392) — a fila durável de "este objeto tem que morrer".
 *
 * Quem agenda nunca apaga: grava a intenção junto da mudança no banco e segue. Quem apaga é a
 * varredura, depois do commit. Essa separação é o que impede a exclusão de destruir dado quando o
 * banco falha, e é o que dá um lugar único para procurar o que ficou para trás.
 */
@Injectable()
export class StorageDeletionRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** Agenda refs para exclusão. Idempotente por ref: reagendar não duplica trabalho útil. */
  async schedule(
    refs: readonly string[],
    reason: StorageDeletionReason,
    tx: Database = this.db,
  ): Promise<number> {
    const unique = [...new Set(refs.filter(Boolean))];
    if (!unique.length) return 0;
    const inserted = await tx
      .insert(storageDeletions)
      .values(unique.map((ref) => ({ id: genId(), ref, reason })))
      .onConflictDoNothing({ target: storageDeletions.ref })
      .returning({ ref: storageDeletions.ref });
    return inserted.length;
  }

  /**
   * Reivindica um lote para esta passada, em UMA instrução.
   *
   * O `UPDATE ... WHERE id IN (SELECT ... FOR UPDATE SKIP LOCKED)` é o que torna duas varreduras
   * simultâneas seguras: a segunda pula as linhas que a primeira já pegou em vez de trabalhar o
   * mesmo lote. Sem isso, o Cloud Run Job (que re-tenta task em falha) fazia duas passadas
   * queimarem a mesma cota de tentativas em dobro.
   *
   * A tentativa é contada AQUI, no claim, e não no fim: se o processo morrer no meio, a ref já
   * gastou a tentativa — melhor superestimar do que uma ref travar a fila para sempre por causa
   * de um worker que sempre morre nela.
   *
   * O backoff exponencial em `last_attempt_at` existe porque sem ele uma indisponibilidade curta
   * do bucket (credencial em rotação, 503 de dez minutos) esgotava a fila inteira: cada passada
   * queimava uma tentativa de cada ref, e em cinco passadas tudo virava `exhausted` — objeto vivo
   * no bucket e nunca mais tentado.
   */
  async claimBatch(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    return this.db
      .update(storageDeletions)
      .set({ attempts: sql`${storageDeletions.attempts} + 1`, lastAttemptAt: new Date() })
      .where(
        sql`${storageDeletions.id} in (
          select ${storageDeletions.id} from ${storageDeletions}
          where ${storageDeletions.attempts} < ${maxAttempts}
            and (
              ${storageDeletions.lastAttemptAt} is null
              or ${storageDeletions.lastAttemptAt} < now() - (interval '1 minute' * power(4, ${storageDeletions.attempts}))
            )
          order by ${storageDeletions.createdAt} asc
          limit ${limit}
          for update skip locked
        )`,
      )
      .returning();
  }

  /**
   * Mesmo predicado do `claimBatch`, SEM reivindicar e sem contar tentativa. Só para o ensaio
   * (`--dry-run`): olhar a fila não pode gastar a cota de tentativas dela.
   */
  async peekPending(limit: number, maxAttempts: number): Promise<StorageDeletionRow[]> {
    return this.db
      .select()
      .from(storageDeletions)
      .where(lt(storageDeletions.attempts, maxAttempts))
      .orderBy(asc(storageDeletions.createdAt))
      .limit(limit);
  }

  async clear(refs: readonly string[]): Promise<void> {
    if (!refs.length) return;
    await this.db.delete(storageDeletions).where(inArray(storageDeletions.ref, [...refs]));
  }

  /**
   * Só registra o motivo — a tentativa já foi contada no claim. Contar de novo aqui faria uma
   * passada valer duas.
   */
  async recordFailure(ref: string, error: string): Promise<void> {
    await this.db
      .update(storageDeletions)
      .set({ lastError: error.slice(0, 500) })
      .where(eq(storageDeletions.ref, ref));
  }

  /** Quantas refs desistiram — sinal de que alguém precisa olhar, não de que está tudo bem. */
  async countExhausted(maxAttempts: number): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(storageDeletions)
      .where(sql`${storageDeletions.attempts} >= ${maxAttempts}`);
    return row?.count ?? 0;
  }

  /**
   * Foto ORIGINAL de job já concluído (#392, critério 2).
   *
   * É o item de maior risco e menor valor do produto: depois do cartoon pronto ela não serve para
   * mais nada, e pode conter outras pessoas no enquadramento e a geolocalização da casa do usuário
   * no EXIF. O teto é o prazo para reprocessar uma falha; passado ele, a foto não tem por que
   * existir. Vale para job de usuário logado também — não é retenção de anônimo, é descarte de
   * insumo consumido.
   */
  async expireConsumedInputs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const consumed = await tx
        .select({ id: generationJobs.id, inputPhotoRef: generationJobs.inputPhotoRef })
        .from(generationJobs)
        .where(
          and(
            inArray(generationJobs.status, ['done', 'failed']),
            isNull(generationJobs.inputDiscardedAt),
            lt(generationJobs.updatedAt, olderThan),
          ),
        )
        .orderBy(asc(generationJobs.updatedAt))
        .limit(limit)
        .for('update', { skipLocked: true });
      if (!consumed.length) return { refs: [], jobs: 0 };

      const refs = new Set<string>();
      for (const job of consumed) {
        // `inputPhotoRef` vem do corpo do enqueue, então só apagamos o input que o SERVIDOR gravou
        // sob a chave deste job. Sem esta cerca, enfileirar um job apontando para o anexo médico
        // de outro tutor faria a varredura apagá-lo.
        if (isJobInputStorageRef(job.inputPhotoRef, job.id)) refs.add(job.inputPhotoRef);
      }

      const scheduled = [...refs];
      await this.schedule(scheduled, 'generation_input_consumed', tx);
      // Marca TODOS os jobs da janela, inclusive aqueles cuja ref não passou na cerca: a varredura
      // já decidiu sobre eles, e deixá-los pendentes faria toda passada relê-los para sempre.
      await tx
        .update(generationJobs)
        .set({ inputDiscardedAt: new Date() })
        .where(inArray(generationJobs.id, consumed.map((job) => job.id)));
      return { refs: scheduled, jobs: consumed.length };
    });
  }

  /**
   * Geração anônima expirada: o funil aha-first gera ANTES do signup, então existe job sem dono
   * nenhum. Sem cadastro não há conta para excluir, e o titular não tem como pedir eliminação de
   * algo que nunca foi vinculado a ele — então o prazo é a única proteção que resta, e o volume
   * cresce a cada uso do funil.
   *
   * CERCA CRÍTICA: `requested_by IS NULL` não basta como definição de "não converteu".
   *
   * O reclaim pós-signup existe desde a #366 (`reclaimAnonymousJobs`), então hoje o job de quem
   * converte deixa de ser anônimo e sai naturalmente do alcance desta varredura. Mas ele só
   * alcança quem passa pelo signup MANDANDO o `anonSessionId` — linha legada, sessão perdida
   * (app reinstalado, id fora da janela) e qualquer cliente que não mande o campo continuam com
   * `requested_by` nulo para sempre. Por isso a condição extra permanece: se algum pet VIVO ainda
   * aponta para o retrato deste job, ele não é órfão — é o avatar de um cliente, e apagá-lo seria
   * perda silenciosa e irreversível de dado 30 dias depois do cadastro.
   */
  async expireAnonymousJobs(olderThan: Date, limit: number): Promise<{ refs: string[]; jobs: number }> {
    return this.db.transaction(async (transaction) => {
      const tx = transaction as Database;
      const expired = await tx
        .select({
          id: generationJobs.id,
          inputPhotoRef: generationJobs.inputPhotoRef,
          result: generationJobs.result,
        })
        .from(generationJobs)
        .where(
          and(
            isNull(generationJobs.requestedBy),
            isNull(generationJobs.petId),
            lt(generationJobs.createdAt, olderThan),
            sql`not exists (
              select 1 from ${pets}
              where ${pets.deletedAt} is null
                and ${pets.avatarUri} is not null
                and ${pets.avatarUri} = ${generationJobs.result}->>'portraitUrl'
            )`,
          ),
        )
        .orderBy(asc(generationJobs.createdAt))
        .limit(limit)
        .for('update', { skipLocked: true });
      if (!expired.length) return { refs: [], jobs: 0 };

      const refs = this.collectJobRefs(expired);
      const scheduled = [...refs];
      await this.schedule(scheduled, 'anonymous_job_expired', tx);
      await tx.delete(generationJobs).where(
        inArray(generationJobs.id, expired.map((job) => job.id)),
      );
      return { refs: scheduled, jobs: expired.length };
    });
  }

  /** Refs de storage de um conjunto de jobs, já com a cerca do input aplicada. */
  private collectJobRefs(jobs: readonly ExpiringJob[]): Set<string> {
    const refs = new Set<string>();
    for (const job of jobs) {
      if (isJobInputStorageRef(job.inputPhotoRef, job.id)) refs.add(job.inputPhotoRef);
      if (job.result?.portraitUrl) refs.add(job.result.portraitUrl);
      if (job.result?.bustUrl) refs.add(job.result.bustUrl);
      for (const portrait of job.result?.portraits ?? []) refs.add(portrait.url);
    }
    return refs;
  }
}

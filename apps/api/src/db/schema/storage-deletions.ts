import { pgTable, uuid, text, timestamp, integer, index, uniqueIndex } from 'drizzle-orm/pg-core';

/**
 * Outbox transacional de exclusão de objeto (#392).
 *
 * O bucket não tem rollback. Apagar o objeto ANTES de commitar o banco significa que qualquer
 * falha depois disso destrói dado de quem NÃO conseguiu se excluir — a ironia máxima numa issue
 * cujo motivo é o direito de eliminação. Então a ordem é: banco primeiro, e nesta mesma transação
 * grava-se a INTENÇÃO de apagar cada objeto. Só depois do commit o objeto morre de fato.
 *
 * Se o processo cair entre o commit e a exclusão, a linha continua aqui e a varredura termina o
 * serviço. O erro passa a ser "objeto sobreviveu mais do que devia" — recuperável — em vez de
 * "dado destruído sem a exclusão ter acontecido", que não volta.
 */
export const storageDeletions = pgTable(
  'storage_deletions',
  {
    id: uuid('id').primaryKey(),
    // Referência canônica do objeto. Sem FK de propósito: a linha precisa sobreviver à morte do
    // dono, que é justamente quando ela existe.
    ref: text('ref').notNull(),
    // De onde veio a intenção — diagnóstico da varredura, sem identificar pessoa.
    reason: text('reason').$type<StorageDeletionReason>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  },
  (t) => [
    index('storage_deletions_created_at_idx').on(t.createdAt),
    // Um objeto tem um destino só: morrer. Agendar a mesma ref duas vezes (conta excluída que já
    // tinha registro médico apagado, job anônimo cujo input já venceu) não é erro — é o mesmo
    // trabalho pedido de novo. Sem esta unicidade, `clear`/`recordFailure`, que endereçam por
    // `ref`, agiriam sobre um conjunto de linhas em vez de uma, e o `exhausted` contaria a mesma
    // ref várias vezes. `reason` fica como diagnóstico do primeiro que pediu.
    uniqueIndex('storage_deletions_ref_key').on(t.ref),
  ],
);

export const STORAGE_DELETION_REASONS = [
  'account_deleted',
  'pet_deleted',
  'medical_record_deleted',
  'generation_input_consumed',
  'anonymous_job_expired',
] as const;
export type StorageDeletionReason = (typeof STORAGE_DELETION_REASONS)[number];

export type StorageDeletionRow = typeof storageDeletions.$inferSelect;
export type NewStorageDeletion = typeof storageDeletions.$inferInsert;

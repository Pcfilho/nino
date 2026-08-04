import { pgTable, uuid, timestamp, integer } from 'drizzle-orm/pg-core';

/**
 * Registro ANÔNIMO de que uma exclusão de conta aconteceu (#392).
 *
 * Decisão do Maestro, 2026-07-25: dado pessoal e dado de saúde são ELIMINADOS, não viram trilha —
 * "trilha de auditoria" não é base legal para reter dado de saúde de quem pediu exclusão. O que
 * sobra aqui é só a prova de que o pedido foi atendido: quando, e quanto foi apagado.
 *
 * ⚠️ Nenhuma coluna pode identificar pessoa ou pet. Sem userId, sem petId, sem e-mail, sem ref de
 * objeto. Se um dia alguém precisar cruzar este evento com uma pessoa, a resposta é não — é
 * exatamente isso que esta tabela existe para NÃO permitir.
 */
export const accountDeletionEvents = pgTable('account_deletion_events', {
  id: uuid('id').primaryKey(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
  petsDeleted: integer('pets_deleted').notNull().default(0),
  medicalRecordsDeleted: integer('medical_records_deleted').notNull().default(0),
  generationJobsDeleted: integer('generation_jobs_deleted').notNull().default(0),
  storageObjectsScheduled: integer('storage_objects_scheduled').notNull().default(0),
});

export type AccountDeletionEventRow = typeof accountDeletionEvents.$inferSelect;
export type NewAccountDeletionEvent = typeof accountDeletionEvents.$inferInsert;

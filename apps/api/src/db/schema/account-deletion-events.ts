import { pgTable, uuid, timestamp, integer } from 'drizzle-orm/pg-core';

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

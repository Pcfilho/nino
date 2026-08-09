import { pgTable, uuid, text, timestamp, integer, index, uniqueIndex } from 'drizzle-orm/pg-core';

export const storageDeletions = pgTable(
  'storage_deletions',
  {
    id: uuid('id').primaryKey(),
    ref: text('ref').notNull(),
    reason: text('reason').$type<StorageDeletionReason>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  },
  (t) => [
    index('storage_deletions_created_at_idx').on(t.createdAt),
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

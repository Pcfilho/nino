import { date, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';
import { users } from './users';

export interface MedicalRecordAttachmentRow {
  id: string;
  name: string;
  mimeType: string;
  url: string;
}

export const medicalRecords = pgTable(
  'medical_records',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    occurredAt: date('occurred_at').notNull(),
    notes: text('notes'),
    attachments: jsonb('attachments')
      .$type<MedicalRecordAttachmentRow[]>()
      .notNull()
      .default([]),
    // Nullable + SET NULL (#392) — ver weights.ts: some o autor, fica o registro do co-tutor.
    // O registro de pet EXCLUSIVO é apagado de verdade; este caminho só alcança pet compartilhado.
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('medical_records_pet_occurred_idx').on(table.petId, table.occurredAt)]
);

export type MedicalRecordRow = typeof medicalRecords.$inferSelect;
export type NewMedicalRecordRow = typeof medicalRecords.$inferInsert;

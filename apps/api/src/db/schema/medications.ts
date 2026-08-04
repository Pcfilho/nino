import {
  date,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  boolean,
} from 'drizzle-orm/pg-core';
import type { DoseStatus } from '@nino/shared';
import { pets } from './pets';
import { users } from './users';

export const medications = pgTable(
  'medications',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    dosage: text('dosage').notNull(),
    times: jsonb('times').$type<string[]>().notNull(),
    startsAt: date('starts_at').notNull(),
    endsAt: date('ends_at'),
    instructions: text('instructions'),
    active: boolean('active').notNull().default(true),
    // Nullable + SET NULL (#392) — ver weights.ts: some o autor, fica o registro do co-tutor.
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('medications_pet_id_idx').on(table.petId)]
);

export const medicationDoses = pgTable(
  'medication_doses',
  {
    id: uuid('id').primaryKey(),
    medicationId: uuid('medication_id')
      .notNull()
      .references(() => medications.id, { onDelete: 'cascade' }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull(),
    status: text('status').$type<Exclude<DoseStatus, 'pending'>>().notNull(),
    // Nullable + SET NULL (#392) — ver weights.ts: some o autor, fica a dose confirmada.
    confirmedBy: uuid('confirmed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('medication_doses_occurrence_idx').on(table.medicationId, table.scheduledAt),
    index('medication_doses_scheduled_idx').on(table.scheduledAt),
  ]
);

export type MedicationRow = typeof medications.$inferSelect;
export type NewMedicationRow = typeof medications.$inferInsert;
export type MedicationDoseRow = typeof medicationDoses.$inferSelect;

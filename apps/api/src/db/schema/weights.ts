import { date, index, numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';
import { users } from './users';

export const weightEntries = pgTable(
  'weight_entries',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
    weightKg: numeric('weight_kg', { precision: 6, scale: 2 }).notNull(),
    measuredAt: date('measured_at').notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('weight_entries_pet_date_idx').on(table.petId, table.measuredAt),
  ]
);

export type WeightEntryRow = typeof weightEntries.$inferSelect;
export type NewWeightEntryRow = typeof weightEntries.$inferInsert;

import { index, date, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { CoreVaccineKey, ImmunizationKind } from '@nino/shared';

import { pets } from './pets';
import { users } from './users';

export const immunizations = pgTable(
  'immunizations',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<ImmunizationKind>().notNull(),
    coreVaccineKey: text('core_vaccine_key').$type<CoreVaccineKey>(),
    name: text('name').notNull(),
    product: text('product'),
    administeredAt: date('administered_at').notNull(),
    nextDueAt: date('next_due_at'),
    reminderDaysBefore: integer('reminder_days_before').notNull().default(7),
    notes: text('notes'),
    // Nullable + SET NULL (#392) — ver weights.ts: some o autor, fica o registro do co-tutor.
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('immunizations_pet_id_idx').on(table.petId),
    index('immunizations_next_due_at_idx').on(table.nextDueAt),
  ]
);

export type ImmunizationRow = typeof immunizations.$inferSelect;
export type NewImmunizationRow = typeof immunizations.$inferInsert;

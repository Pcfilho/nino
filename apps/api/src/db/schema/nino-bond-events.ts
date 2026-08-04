import type { NinoCareType } from '@nino/shared';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';

/** Ledger de recompensa, separado dos fatos clínicos que podem ser corrigidos pelo tutor. */
export const ninoBondEvents = pgTable(
  'nino_bond_events',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    type: text('type').$type<NinoCareType>().notNull(),
    sourceId: uuid('source_id').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('nino_bond_events_pet_occurred_idx').on(table.petId, table.occurredAt),
    uniqueIndex('nino_bond_events_type_source_idx').on(table.type, table.sourceId),
  ]
);

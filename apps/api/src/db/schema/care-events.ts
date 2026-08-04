import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';

export const careEvents = pgTable(
  'care_events',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    sourceId: uuid('source_id').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('care_events_pet_occurred_idx').on(table.petId, table.occurredAt),
    uniqueIndex('care_events_type_source_idx').on(table.type, table.sourceId),
  ]
);

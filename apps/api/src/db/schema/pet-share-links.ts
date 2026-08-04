import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';

export const petShareLinks = pgTable(
  'pet_share_links',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('pet_share_links_pet_id_idx').on(table.petId)]
);

export type PetShareLinkRow = typeof petShareLinks.$inferSelect;

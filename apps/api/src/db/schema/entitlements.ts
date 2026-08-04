import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { users } from './users';

/** Local cache of RevenueCat, whose webhook remains the source of truth. */
export const userEntitlements = pgTable('user_entitlements', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  entitlement: text('entitlement').notNull(),
  source: text('source').$type<'revenuecat'>().notNull(),
  status: text('status').$type<'active' | 'expired' | 'cancelled' | 'refunded'>().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  rcCustomerId: text('rc_customer_id').notNull(),
  lastEventAt: timestamp('last_event_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** RevenueCat delivery log: unique id turns at-least-once delivery into an idempotent mutation. */
export const revenueCatEvents = pgTable('revenuecat_events', {
  id: uuid('id').primaryKey(),
  eventId: text('event_id').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex('revenuecat_events_event_id_unique').on(table.eventId)]);

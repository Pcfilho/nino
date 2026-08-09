import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, timestamp, integer, numeric, index, check } from 'drizzle-orm/pg-core';

export const generationCampaigns = pgTable(
  'generation_campaigns',
  {
    id: uuid('id').primaryKey(),
    label: text('label').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    dailyGlobalLimit: integer('daily_global_limit').notNull(),
    dailyRegenerationLimit: integer('daily_regeneration_limit'),
    // Obrigatória: o pool é compartilhado com o Dr. Pet sob um budget de US$132/mês (#359).
    hardCapUsd: numeric('hard_cap_usd', { precision: 12, scale: 6 }).notNull(),
    countsFrom: timestamp('counts_from', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedReason: text('closed_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('generation_campaigns_window_idx').on(t.startsAt, t.endsAt),
    check('generation_campaigns_window_ck', sql`${t.endsAt} > ${t.startsAt}`),
    check('generation_campaigns_hard_cap_ck', sql`${t.hardCapUsd} > 0`),
    check('generation_campaigns_global_limit_ck', sql`${t.dailyGlobalLimit} > 0`),
    check(
      'generation_campaigns_regeneration_limit_ck',
      sql`${t.dailyRegenerationLimit} is null or ${t.dailyRegenerationLimit} > 0`,
    ),
    check(
      'generation_campaigns_counts_from_ck',
      sql`${t.countsFrom} is null or ${t.countsFrom} <= ${t.startsAt}`,
    ),
  ],
);

export type GenerationCampaignRow = typeof generationCampaigns.$inferSelect;
export type NewGenerationCampaign = typeof generationCampaigns.$inferInsert;

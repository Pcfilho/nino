import { sql } from 'drizzle-orm';
import { boolean, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

export const promptKeyEnum = pgEnum('prompt_key', ['vision', 'portrait', 'drpet']);

export const systemPrompts = pgTable(
  'system_prompts',
  {
    id: uuid('id').primaryKey(),
    key: promptKeyEnum('key').notNull(),
    version: text('version').notNull(),
    content: text('content').notNull(),
    isActive: boolean('is_active').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('system_prompts_key_version_idx').on(t.key, t.version),
    uniqueIndex('system_prompts_one_active_key_idx').on(t.key).where(sql`${t.isActive} = true`),
  ],
);

export type SystemPromptRow = typeof systemPrompts.$inferSelect;
export type NewSystemPrompt = typeof systemPrompts.$inferInsert;

import { pgTable, uuid, text, jsonb, timestamp, index, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { generationJobs } from './generation-jobs';

export const generationRatings = pgTable(
  'generation_ratings',
  {
    id: uuid('id').primaryKey(),
    jobId: uuid('job_id').notNull().references(() => generationJobs.id, { onDelete: 'cascade' }),
    expression: text('expression').notNull(),
    verdict: text('verdict').notNull(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    note: text('note'),
    anonSessionId: text('anon_session_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('generation_ratings_job_idx').on(t.jobId)],
);

export type GenerationRatingRow = typeof generationRatings.$inferSelect;
export type NewGenerationRating = typeof generationRatings.$inferInsert;

export const generationSetRatings = pgTable(
  'generation_set_ratings',
  {
    id: uuid('id').primaryKey(),
    jobId: uuid('job_id').notNull().references(() => generationJobs.id, { onDelete: 'cascade' }),
    samePet: boolean('same_pet').notNull(),
    anonSessionId: text('anon_session_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('generation_set_ratings_job_idx').on(t.jobId)],
);

export type GenerationSetRatingRow = typeof generationSetRatings.$inferSelect;
export type NewGenerationSetRating = typeof generationSetRatings.$inferInsert;

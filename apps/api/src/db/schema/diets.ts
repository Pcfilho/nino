import type { PortionUnit } from '@nino/shared';
import { isNull } from 'drizzle-orm';
import { boolean, index, integer, jsonb, numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { pets } from './pets';
import { users } from './users';

export const dietPlans = pgTable(
  'diet_plans',
  {
    id: uuid('id').primaryKey(),
    petId: uuid('pet_id').notNull().references(() => pets.id, { onDelete: 'cascade' }),
    foodName: text('food_name').notNull(),
    portionAmount: numeric('portion_amount', { precision: 8, scale: 2 }).notNull(),
    portionUnit: text('portion_unit').$type<PortionUnit>().notNull(),
    mealsPerDay: integer('meals_per_day').notNull(),
    times: jsonb('times').$type<string[]>().notNull(),
    notes: text('notes'),
    active: boolean('active').notNull().default(true),
    // Nullable + SET NULL (#392) — ver weights.ts: some o autor, fica o registro do co-tutor.
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [index('diet_plans_pet_id_idx').on(table.petId).where(isNull(table.deletedAt))]
);

export type DietPlanRow = typeof dietPlans.$inferSelect;
export type NewDietPlanRow = typeof dietPlans.$inferInsert;

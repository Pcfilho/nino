import { relations } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  primaryKey,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { PetMemberRole, PetSex, PetSizeCategory, Species } from '@nino/shared';

import { users } from './users';

export const pets = pgTable('pets', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  species: text('species').$type<Species>().notNull(),
  sizeCategory: text('size_category').$type<PetSizeCategory>(),
  breed: text('breed'),
  baseColor: text('base_color'),
  birthdate: date('birthdate'),
  birthdateIsEstimated: boolean('birthdate_is_estimated').notNull().default(false),
  sex: text('sex').$type<PetSex>(),
  neutered: boolean('neutered'),
  photoUri: text('photo_uri'),
  avatarUri: text('avatar_uri'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const petMembers = pgTable(
  'pet_members',
  {
    petId: uuid('pet_id')
      .notNull()
      .references(() => pets.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<PetMemberRole>().notNull().default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.petId, table.userId] }),
    index('pet_members_user_id_idx').on(table.userId),
  ]
);

export const petsRelations = relations(pets, ({ many }) => ({ members: many(petMembers) }));
export const petMembersRelations = relations(petMembers, ({ one }) => ({
  pet: one(pets, { fields: [petMembers.petId], references: [pets.id] }),
  user: one(users, { fields: [petMembers.userId], references: [users.id] }),
}));

export type PetRow = typeof pets.$inferSelect;
export type NewPetRow = typeof pets.$inferInsert;

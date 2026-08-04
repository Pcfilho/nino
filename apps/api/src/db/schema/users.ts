import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';

// Identidade do app (perfil), chaveada pelo Clerk (ADR 0004). Posse do pet é N:N
// via pet_members (ADR 0003) — entra com o slice de geração/saúde, não aqui.
export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  clerkUserId: text('clerk_user_id').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  // Consumida pelo endpoint explícito de onboarding; evita executar a admissão de geração
  // no guard global de autenticação a cada request.
  signupMiniSetEvaluatedAt: timestamp('signup_mini_set_evaluated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

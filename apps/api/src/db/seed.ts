import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { genId } from '@nino/shared';
import { and, eq } from 'drizzle-orm';

import * as schema from './schema';
import { describeConnectionFailure, resolveDatabaseUrl } from './dev-connection';
import { EMBEDDED_PROMPTS, PROMPT_KEYS } from '../modules/generation/prompt-registry.defaults';

async function main() {
  const pool = new Pool({ connectionString: resolveDatabaseUrl() });
  const db = drizzle(pool, { schema });

  await db
    .insert(schema.users)
    .values({ id: genId(), clerkUserId: 'dev_seed_user', email: 'dev@nino.local', name: 'Dev Seed' })
    .onConflictDoNothing({ target: schema.users.clerkUserId });

  for (const key of PROMPT_KEYS) {
    const fallback = EMBEDDED_PROMPTS[key];
    await db.transaction(async (tx) => {
      await tx.insert(schema.systemPrompts).values({
        id: genId(),
        key,
        version: fallback.version,
        content: fallback.content,
        isActive: false,
      }).onConflictDoNothing({ target: [schema.systemPrompts.key, schema.systemPrompts.version] });

      const active = await tx.select({ id: schema.systemPrompts.id })
        .from(schema.systemPrompts)
        .where(and(eq(schema.systemPrompts.key, key), eq(schema.systemPrompts.isActive, true)))
        .limit(1);
      if (active.length === 0) {
        await tx.update(schema.systemPrompts).set({ isActive: true, updatedAt: new Date() })
          .where(and(
            eq(schema.systemPrompts.key, key),
            eq(schema.systemPrompts.version, fallback.version),
          ));
      }
    });
  }

  console.log('seed ok (user + embedded prompt registry)');
  await pool.end();
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    const hint = describeConnectionFailure(e, resolveDatabaseUrl());
    if (hint) console.error(`\n${hint}`);
    process.exit(1);
  });
}

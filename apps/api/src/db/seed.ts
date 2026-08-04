import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { genId } from '@nino/shared';
import { and, eq } from 'drizzle-orm';

import * as schema from './schema';
import { describeConnectionFailure, resolveDatabaseUrl } from './dev-connection';
import { EMBEDDED_PROMPTS, PROMPT_KEYS } from '../modules/generation/prompt-registry.defaults';

// Seed idempotente (dev). Rodar: pnpm --filter @nino/api db:seed.
// O `.env` é OPCIONAL (`--env-file-if-exists`): sem ele o seed usa o Postgres do docker-compose,
// igual ao `db:migrate` — os dois comandos aparecem na mesma sequência de toda a documentação e
// exigir configuração manual só de um deles quebrava quem seguia o README (#500).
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

// Só executa quando ESTE arquivo é o entrypoint (#474) — mesma guarda dos scripts de ops (#459).
// Sem ela, `dist/db/seed.js` — que o `nest build` emite e o Dockerfile empacota — rodaria o seed
// contra o banco de PRODUÇÃO no ato de qualquer `require` acidental: insere o usuário de dev e,
// se nenhuma versão estiver ativa, marca a versão embarcada do prompt do Dr. Pet como ativa,
// trocando o comportamento clínico sem deploy e sem trilha de auditoria — `seed.ts` é o ÚNICO
// escritor de `isActive` no repo, então essa ativação não passa por nenhuma revisão.
// `pnpm api db:seed` roda com `tsx`, onde
// `require.main === module` é `true` para o entrypoint — a guarda não muda o caminho de uso.
if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    // Depois do dump: a linha que diz o que fazer. O erro do drizzle imprime a query inteira antes
    // da causa, então o `ECONNREFUSED` some no meio — e "subir o compose" é o conserto de quase
    // todo seed que falha em máquina de dev (#500).
    const hint = describeConnectionFailure(e, resolveDatabaseUrl());
    if (hint) console.error(`\n${hint}`);
    process.exit(1);
  });
}

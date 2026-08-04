import type { Config } from 'drizzle-kit';

import { resolveDatabaseUrl } from './src/db/dev-connection';

// Postgres (api) — separado do drizzle.config do mobile (sqlite/expo). Schema por-módulo
// via barrel. `generate` é offline (diff do schema); `migrate` usa a url.
//
// O default de dev vem de `dev-connection` e NÃO fica escrito aqui: o `db:seed` precisa do mesmo
// valor, e duas cópias da mesma URL divergem em silêncio (#500).
export default {
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
} satisfies Config;

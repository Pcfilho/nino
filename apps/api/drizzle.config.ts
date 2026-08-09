import type { Config } from 'drizzle-kit';

import { resolveDatabaseUrl } from './src/db/dev-connection';

export default {
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
} satisfies Config;

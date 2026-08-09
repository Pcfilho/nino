export const DEV_DATABASE_URL = 'postgres://nino:nino@localhost:5432/nino';

export function resolveDatabaseUrl(env: { DATABASE_URL?: string } = process.env): string {
  const configured = env.DATABASE_URL?.trim();
  return configured ? configured : DEV_DATABASE_URL;
}

export function describeConnectionFailure(error: unknown, url: string): string | null {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current);
    if ((current as { code?: unknown }).code === 'ECONNREFUSED') {
      return `Não consegui conectar em ${url}. O Postgres local está de pé? Suba com \`docker compose up -d\` (ou aponte DATABASE_URL para o seu banco).`;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

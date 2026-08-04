/**
 * Conexão de DESENVOLVIMENTO com o Postgres local — fonte única do default (#500).
 *
 * A URL precisa ser a mesma em dois lugares que rodam FORA do Nest (e portanto fora da validação
 * Zod de `config/env.ts`): o `drizzle.config.ts`, usado por `db:migrate`, e o `db/seed.ts`, usado
 * por `db:seed`. Toda a documentação do repo manda rodar os dois em sequência; tê-los divergindo
 * fazia um funcionar sem `.env` e o outro não.
 *
 * O valor casa com o que o `docker-compose.yml` sobe — e há cerca lendo o compose para garantir
 * que continue casando.
 *
 * Isto NÃO é fallback de produção: em produção a `DATABASE_URL` vem do Secret Manager e o boot é
 * validado pelo Zod. Aqui só existe o caso "clonei o repo, subi o compose, quero rodar".
 */
export const DEV_DATABASE_URL = 'postgres://nino:nino@localhost:5432/nino';

/** Resolve a URL do banco, tratando env ausente OU vazia como "usa a stack local". */
export function resolveDatabaseUrl(env: { DATABASE_URL?: string } = process.env): string {
  const configured = env.DATABASE_URL?.trim();
  return configured ? configured : DEV_DATABASE_URL;
}

/**
 * Traduz "banco não está de pé" para uma instrução (#500).
 *
 * O drizzle embrulha o `ECONNREFUSED` num `DrizzleQueryError` que imprime a query inteira e os
 * parâmetros antes da causa — quem segue o README vê um muro de SQL e nenhuma indicação de que só
 * faltou subir o compose. Devolve `null` para qualquer outro erro: dar o palpite errado com
 * confiança é pior que não dar palpite nenhum.
 */
export function describeConnectionFailure(error: unknown, url: string): string | null {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === 'object' && !seen.has(current)) {
    seen.add(current); // corrente de `cause` cíclica não pode virar laço infinito
    if ((current as { code?: unknown }).code === 'ECONNREFUSED') {
      return `Não consegui conectar em ${url}. O Postgres local está de pé? Suba com \`docker compose up -d\` (ou aponte DATABASE_URL para o seu banco).`;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return null;
}

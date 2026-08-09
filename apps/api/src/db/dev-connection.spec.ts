import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEV_DATABASE_URL, describeConnectionFailure, resolveDatabaseUrl } from './dev-connection';

describe('db/dev-connection', () => {
  it('usa a DATABASE_URL do ambiente quando ela existe', () => {
    expect(resolveDatabaseUrl({ DATABASE_URL: 'postgres://real@host:5432/prod' })).toBe(
      'postgres://real@host:5432/prod',
    );
  });

  it('cai no default de dev quando a env não traz nada', () => {
    expect(resolveDatabaseUrl({})).toBe(DEV_DATABASE_URL);
  });

  it('trata string vazia como ausente, e não como URL válida', () => {
    expect(resolveDatabaseUrl({ DATABASE_URL: '' })).toBe(DEV_DATABASE_URL);
    expect(resolveDatabaseUrl({ DATABASE_URL: '   ' })).toBe(DEV_DATABASE_URL);
  });

  describe('describeConnectionFailure', () => {
    it('reconhece o ECONNREFUSED ANINHADO, que é a forma real que o drizzle produz', () => {
      const real = Object.assign(new Error('Failed query: insert into "users" ...'), {
        cause: Object.assign(new AggregateError([], ''), { code: 'ECONNREFUSED' }),
      });

      expect(describeConnectionFailure(real, 'postgres://x@localhost:5432/y')).toContain(
        'docker compose up -d',
      );
      expect(describeConnectionFailure(real, 'postgres://x@localhost:5432/y')).toContain(
        'postgres://x@localhost:5432/y',
      );
    });

    it('não chuta "suba o compose" para um erro que não é de conexão', () => {
      const outro = Object.assign(new Error('relation "users" does not exist'), { code: '42P01' });

      expect(describeConnectionFailure(outro, DEV_DATABASE_URL)).toBeNull();
      expect(describeConnectionFailure(undefined, DEV_DATABASE_URL)).toBeNull();
    });

    it('não entra em laço quando a corrente de `cause` é cíclica', () => {
      const a: { cause?: unknown } = {};
      const b = { cause: a };
      a.cause = b;

      expect(describeConnectionFailure(a, DEV_DATABASE_URL)).toBeNull();
    });
  });

  it('o default de dev casa com o Postgres que o docker-compose sobe', () => {
    const compose = readFileSync(join(__dirname, '../../../../docker-compose.yml'), 'utf8');
    const value = (key: string): string => {
      const found = compose.match(new RegExp(`^\\s*${key}:\\s*(\\S+)`, 'm'));
      if (!found) throw new Error(`docker-compose.yml não declara ${key}`);
      return found[1];
    };
    const port = compose.match(/^\s*-\s*'(\d+):5432'/m);
    if (!port) throw new Error('docker-compose.yml não publica a porta do postgres');

    const user = value('POSTGRES_USER');
    const password = value('POSTGRES_PASSWORD');
    const database = value('POSTGRES_DB');

    expect(DEV_DATABASE_URL).toBe(`postgres://${user}:${password}@localhost:${port[1]}/${database}`);
  });
});

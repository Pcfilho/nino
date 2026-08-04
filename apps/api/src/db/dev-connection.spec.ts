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
    // Este é o caminho do repo recém-clonado (#500): sem `.env`, `pnpm api db:seed` precisa
    // funcionar contra o Postgres do docker-compose, que é o que toda a documentação manda subir.
    expect(resolveDatabaseUrl({})).toBe(DEV_DATABASE_URL);
  });

  it('trata string vazia como ausente, e não como URL válida', () => {
    // `DATABASE_URL=` num `.env` produz string vazia, que passaria por um `??` e chegaria ao `pg`
    // como connection string inválida — erro de driver em vez do default que funciona.
    expect(resolveDatabaseUrl({ DATABASE_URL: '' })).toBe(DEV_DATABASE_URL);
    expect(resolveDatabaseUrl({ DATABASE_URL: '   ' })).toBe(DEV_DATABASE_URL);
  });

  describe('describeConnectionFailure', () => {
    it('reconhece o ECONNREFUSED ANINHADO, que é a forma real que o drizzle produz', () => {
      // Medido rodando o seed sem Postgres: o drizzle devolve um erro cuja `cause` é que carrega
      // o `code`. Procurar `code` só no erro de cima deixaria a dica muda exatamente no caso
      // comum — e a cerca ficaria verde se ela testasse a forma conveniente em vez da real.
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
      // Dar o palpite errado com confiança manda a pessoa depurar o docker por causa de, digamos,
      // uma migration faltando.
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

  /**
   * A cerca que importa: o default só serve porque casa com a stack local. Se alguém trocar a
   * senha do Postgres no `docker-compose.yml`, o default vira uma URL que não conecta — e o
   * sintoma apareceria como "seed não funciona", longe da causa. Esta cerca lê o compose DE
   * VERDADE, então ela cai no commit que causa a divergência, não meses depois.
   */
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

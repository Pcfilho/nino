import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const poolConstructor = jest.fn();
const poolEnd = jest.fn().mockResolvedValue(undefined);
const drizzleFactory = jest.fn();

jest.mock('pg', () => ({
  Pool: class {
    constructor(...args: unknown[]) {
      poolConstructor(...args);
    }

    end = poolEnd;
  },
}));

jest.mock('drizzle-orm/node-postgres', () => ({
  drizzle: (...args: unknown[]) => drizzleFactory(...args),
}));

describe('db/seed', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    jest.resetModules();
    poolConstructor.mockClear();
    drizzleFactory.mockClear();
  });

  afterEach(() => {
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it('não abre conexão com o banco quando é apenas importado', async () => {
    process.env.DATABASE_URL = 'postgres://cerca-474/nunca-deve-ser-usada';

    await import('./seed');
    await new Promise((resolve) => setImmediate(resolve));

    expect(poolConstructor).not.toHaveBeenCalled();
    expect(drizzleFactory).not.toHaveBeenCalled();
  });

  it('continua executando quando é o entrypoint — a guarda não mata o `pnpm api db:seed`', () => {
    const result = spawnSync(
      process.execPath,
      ['--require', 'ts-node/register', join(__dirname, 'seed.ts')],
      {
        cwd: join(__dirname, '..', '..'),
        encoding: 'utf8',
        timeout: 60_000,
        env: {
          ...process.env,
          DATABASE_URL: 'postgres://cerca:474@127.0.0.1:1/nunca-sobe',
          TS_NODE_TRANSPILE_ONLY: 'true',
        },
      },
    );

    expect(result.status).toBe(1);
    expect(`${result.stdout}${result.stderr}`).toMatch(/ECONNREFUSED/);
  }, 90_000);
});

/**
 * Cerca da #474: `seed.ts` não pode rodar no ato do import.
 *
 * `nest build` compila `src/**` inteiro, então `dist/db/seed.js` viaja dentro da imagem de
 * produção. Sem a guarda `require.main === module`, qualquer `require` acidental desse arquivo
 * executa o seed contra o banco real — insere usuário de dev e pode marcar como ATIVA a versão
 * embarcada do prompt do Dr. Pet, trocando o comportamento clínico sem log e sem deploy.
 *
 * O teste não afirma "a guarda está escrita" (isso um mock apagaria junto com o defeito): ele
 * importa o módulo de verdade e mede o EFEITO — nenhum pool de Postgres é aberto. Removendo a
 * guarda, o import volta a chamar `main()`, o `new Pool(...)` acontece, e este teste fica vermelho.
 *
 * LIMITE DESTA CERCA, medido e assumido: ela observa o efeito pela porta que o seed usa HOJE
 * (`pg.Pool` + `drizzle`). Se o seed for reescrito para acessar o banco por outro caminho — via
 * `DrizzleModule`, via um repositório — e a guarda cair no mesmo refactor, o teste segue verde
 * enquanto o seed volta a rodar no import. Quem mexer no acesso a banco deste arquivo precisa
 * mexer também nos mocks abaixo.
 */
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
    // O seed é assíncrono: sem a guarda, o `new Pool` acontece de forma síncrona no corpo de
    // `main()`, mas deixamos a microtask fila drenar para não depender desse detalhe.
    await new Promise((resolve) => setImmediate(resolve));

    expect(poolConstructor).not.toHaveBeenCalled();
    expect(drizzleFactory).not.toHaveBeenCalled();
  });

  it('continua executando quando é o entrypoint — a guarda não mata o `pnpm api db:seed`', () => {
    // A outra metade da cerca. O teste acima prova que o import não roda o seed; sem este, a
    // forma mais fácil de deixá-lo verde seria quebrar o seed de vez. Aqui rodamos o arquivo
    // como entrypoint de verdade (um processo filho, do mesmo jeito que o script `db:seed`),
    // apontando o `DATABASE_URL` para uma porta morta: se `main()` executou, o processo morre
    // tentando conectar. Se a guarda tivesse virado sempre-falsa, ele sairia com sucesso e
    // silencioso — e é exatamente esse silêncio que esta asserção proíbe.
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

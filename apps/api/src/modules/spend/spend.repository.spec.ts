import { PgDialect } from 'drizzle-orm/pg-core';

import type { Database } from '../../db/drizzle.module';
import { SpendRepository } from './spend.repository';

function compiled(where: unknown): string {
  return new PgDialect().sqlToQuery(where as never).sql;
}

function repoWith(imageRow: unknown, chatRow: unknown) {
  const wheres: unknown[] = [];
  const results = [[imageRow], [chatRow]];
  const chain = () => {
    const c: Record<string, unknown> = {
      from: () => c,
      where: (value: unknown) => {
        wheres.push(value);
        return c;
      },
      then: (resolve: (value: unknown[]) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(results.shift() ?? []).then(resolve, reject),
    };
    return c;
  };
  const db = { select: () => chain() } as unknown as Database;
  return { repo: new SpendRepository(db), wheres };
}

const SINCE = new Date('2026-07-25T00:00:00.000Z');
const UNTIL = new Date('2026-07-25T12:00:00.000Z');

describe('SpendRepository', () => {
  it('separa o gasto de imagem do gasto de chat e soma o total', async () => {
    const { repo } = repoWith(
      { usd: '1.500000', calls: 12, estimated: '0.480000' },
      { usd: '0.250000', messages: 5 },
    );

    const report = await repo.byPurpose(SINCE, UNTIL);

    expect(report).toEqual({
      imageUsd: 1.5,
      chatUsd: 0.25,
      totalUsd: 1.75,
      estimatedUsd: 0.48,
      imageCalls: 12,
      chatMessages: 5,
    });
  });

  /**
   * Só a resposta do assistente carrega custo. Contar a mensagem do usuário dobraria o denominador
   * do custo por mensagem sem mudar o numerador — e o número por mensagem é justamente o que a
   * #359 pede para reavaliar `DRPET_DAILY_GLOBAL_LIMIT`.
   */
  it('conta apenas mensagens do assistente no lado do chat', async () => {
    const { repo, wheres } = repoWith(
      { usd: '0', calls: 0, estimated: '0' },
      { usd: '0', messages: 0 },
    );

    await repo.byPurpose(SINCE, UNTIL);

    const chatWhere = compiled(wheres[1]);
    expect(chatWhere).toContain('"role" = ');
    expect(chatWhere).toContain('"created_at" >=');
    expect(chatWhere).toContain('"created_at" <');
  });

  it('janela vazia devolve zeros em vez de NaN', async () => {
    const { repo } = repoWith({ usd: '0', calls: 0, estimated: '0' }, { usd: '0', messages: 0 });

    await expect(repo.byPurpose(SINCE, UNTIL)).resolves.toMatchObject({
      imageUsd: 0,
      chatUsd: 0,
      totalUsd: 0,
    });
  });

  /**
   * `numeric` do Postgres volta como STRING no driver. Somar sem converter concatenaria
   * ("1.5" + "0.25" = "1.50.25") e o relatório mentiria de um jeito difícil de notar.
   */
  it('converte numeric (string) para número antes de somar', async () => {
    const { repo } = repoWith(
      { usd: '1.500000', calls: 1, estimated: '0' },
      { usd: '0.250000', messages: 1 },
    );

    const report = await repo.byPurpose(SINCE, UNTIL);

    expect(typeof report.totalUsd).toBe('number');
    expect(report.totalUsd).toBeCloseTo(1.75, 6);
  });
});

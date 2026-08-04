import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validateEnv } from './env';

/**
 * CERCA DA #359 — o budget declarado não pode contradizer o que o teto de geração custa.
 *
 * O defeito não foi um número errado, foi DOIS números escolhidos em momentos diferentes e nunca
 * comparados: `GENERATION_DAILY_GLOBAL_LIMIT` = 25/dia custa US$132/mês, e o repo afirmava um
 * budget de R$100 ≈ US$18 — 7,3× menos — em 11 lugares. Documentação não tem `expect`, então a
 * única cerca honesta aqui é MECÂNICA: um lado vem de `env.ts` em runtime, o outro do texto.
 *
 * Uma cerca que só reafirmasse o texto atual ("o doc diz US$132") não provaria nada — ficaria verde
 * enquanto alguém dobrasse o teto. É por isso que o número esperado é COMPUTADO a partir dos
 * defaults do schema, e não escrito aqui.
 */

const REPO_ROOT = join(__dirname, '..', '..', '..', '..');

/**
 * Câmbio usado para a conversão declarada nos docs. Não existe cotação no repo (e não deveria — não
 * é dado de código), então a checagem da linha em reais tem tolerância: o que ela precisa impedir é
 * a divergência de ORDEM DE GRANDEZA que a #359 encontrou (7,3×), não a flutuação do dólar.
 */
const BRL_PER_USD = 5.45;
const BRL_TOLERANCE = 0.1;

/**
 * Todo arquivo que AFIRMA o budget mensal. Lista explícita em vez de varredura do repo inteiro:
 * varredura pegaria as menções históricas ("antes era R$100") e as de pesquisa de mercado, e uma
 * cerca que precisa de exceções não segura ninguém.
 *
 * Achar um lugar novo é `grep -rn 'budget' docs/ apps/api/src/`. Se você adicionou uma afirmação de
 * budget num arquivo fora desta lista, adicione o arquivo aqui — é o ponto todo.
 */
const FILES_THAT_STATE_THE_BUDGET = [
  'docs/backend/provider-spend-monitoring.md',
  'docs/backend/generation-campaign.md',
  'docs/backend/DEPLOY.md',
  'docs/design/specs/spec-06-onboarding-captura.md',
  'apps/api/src/ops/campaign.ts',
  'apps/api/src/db/schema/generation-campaigns.ts',
  'apps/api/src/modules/spend/spend.repository.ts',
  'apps/api/src/modules/generation/generation-campaign.service.ts',
  'apps/api/src/modules/generation/generation-campaign.service.spec.ts',
];

/**
 * Uma AFIRMAÇÃO de budget: cifra mensal logo depois da palavra "budget", na mesma frase.
 *
 * `[^.\n]` impede atravessar ponto ou linha, então "budget ... Cloud Billing. **O valor é R$720**"
 * não casa, e menções históricas em que a cifra vem ANTES da palavra ("os R$ 100 de budget da
 * época") também não — nas duas o texto não está afirmando o budget vigente.
 */
const BUDGET_CLAIM = /budget[^.\n]{0,60}?(?:US\$ ?([\d.,]+)|R\$ ?([\d.,]+))\/mês/gi;

function read(relativePath: string): string {
  return readFileSync(join(REPO_ROOT, relativePath), 'utf8');
}

function toNumber(figure: string): number {
  return Number(figure.replaceAll('.', '').replace(',', '.'));
}

/** Custo mensal do teto BASE, com os defaults do próprio schema — não com números escritos aqui. */
function monthlyCostOfTheCeilingUsd(): number {
  const env = validateEnv({ APP_CHECK_ENABLED: 'false' });
  const perGeneration =
    env.GENERATION_VISION_COST_USD +
    env.GENERATION_IMAGE_PRO_COST_USD +
    env.GENERATION_CUTOUT_COST_USD;
  return perGeneration * env.GENERATION_DAILY_GLOBAL_LIMIT * 30;
}

describe('#359 — o budget declarado bate com o que GENERATION_DAILY_GLOBAL_LIMIT custa', () => {
  it('a tabela de aritmética do doc de gasto usa o custo real dos defaults do env', () => {
    const doc = read('docs/backend/provider-spend-monitoring.md');
    const row = /\| budget declarado \| US\$ ?([\d.,]+)\/mês ≈ \*\*R\$ ?([\d.,]+)\*\* \|/.exec(doc);

    expect(row).not.toBeNull();
    const [, declaredUsd, declaredBrl] = row!;

    expect(Math.round(toNumber(declaredUsd))).toBe(Math.round(monthlyCostOfTheCeilingUsd()));
    expect(toNumber(declaredBrl)).toBeCloseTo(
      toNumber(declaredUsd) * BRL_PER_USD,
      -Math.log10(toNumber(declaredUsd) * BRL_PER_USD * BRL_TOLERANCE)
    );
  });

  it('a projeção de 30 dias impressa no doc é a mesma aritmética', () => {
    const doc = read('docs/backend/provider-spend-monitoring.md');
    const projection = /\| projeção em 30 dias \| \*\*US\$ ?([\d.,]+)\*\* \|/.exec(doc);

    expect(projection).not.toBeNull();
    expect(Math.round(toNumber(projection![1]))).toBe(Math.round(monthlyCostOfTheCeilingUsd()));
  });

  /**
   * A parte que o #359 realmente cobra: o número estava em 11 lugares, e corrigir um deles deixaria
   * os outros dez afirmando o valor antigo. Aqui todo lugar que afirma o budget tem que afirmar o
   * MESMO valor.
   */
  it.each(FILES_THAT_STATE_THE_BUDGET)('%s afirma o budget vigente, e só ele', (relativePath) => {
    const expectedUsd = Math.round(monthlyCostOfTheCeilingUsd());
    const expectedBrl = Math.round((expectedUsd * BRL_PER_USD) / 10) * 10;
    const content = read(relativePath);

    const claims = [...content.matchAll(BUDGET_CLAIM)].map(([match, usd, brl]) => ({
      match,
      currency: usd ? ('USD' as const) : ('BRL' as const),
      value: toNumber(usd ?? brl),
    }));

    // Arquivo listado sem nenhuma afirmação: ou a afirmação foi apagada (e a lista precisa saber),
    // ou foi reescrita num formato que este check não lê — as duas merecem conversa, não silêncio.
    expect(claims.length).toBeGreaterThan(0);
    expect(
      claims.filter(({ currency, value }) =>
        currency === 'USD' ? value !== expectedUsd : Math.abs(value - expectedBrl) > expectedBrl * BRL_TOLERANCE
      )
    ).toEqual([]);
  });

  /**
   * A alternativa descartada, cercada para ninguém re-derivar: baixar o teto para caber em US$18/mês
   * daria ~3 gerações/dia, e o `superRefine` do #335 RECUSA o boot — a partição 15/10 não cabe em 3.
   * Não era um número menor, era redesenhar a partição de cota.
   */
  it('o teto que caberia em R$100 (~3/dia) nem sobe o serviço — a partição 15/10 não cabe', () => {
    const budgetThatWasDeclaredBeforeUsd = 18;
    const env = validateEnv({ APP_CHECK_ENABLED: 'false' });
    const perGeneration =
      env.GENERATION_VISION_COST_USD +
      env.GENERATION_IMAGE_PRO_COST_USD +
      env.GENERATION_CUTOUT_COST_USD;
    const ceilingThatFits = Math.floor(budgetThatWasDeclaredBeforeUsd / 30 / perGeneration);

    expect(ceilingThatFits).toBe(3);
    expect(() =>
      validateEnv({
        APP_CHECK_ENABLED: 'false',
        GENERATION_DAILY_GLOBAL_LIMIT: String(ceilingThatFits),
      })
    ).toThrow('acquisition reserve must not exceed global limit');
    // Mesmo zerando a reserva, o teto de regeração (10) continua não cabendo em 3.
    expect(() =>
      validateEnv({
        APP_CHECK_ENABLED: 'false',
        GENERATION_DAILY_GLOBAL_LIMIT: String(ceilingThatFits),
        GENERATION_DAILY_ACQUISITION_RESERVE: '1',
      })
    ).toThrow('regeneration limit must not exceed global limit minus acquisition reserve');
  });
});

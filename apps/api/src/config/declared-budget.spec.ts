import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validateEnv } from './env';


const REPO_ROOT = join(__dirname, '..', '..', '..', '..');

const BRL_PER_USD = 5.45;
const BRL_TOLERANCE = 0.1;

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

const BUDGET_CLAIM = /budget[^.\n]{0,60}?(?:US\$ ?([\d.,]+)|R\$ ?([\d.,]+))\/mês/gi;

function read(relativePath: string): string {
  return readFileSync(join(REPO_ROOT, relativePath), 'utf8');
}

function toNumber(figure: string): number {
  return Number(figure.replaceAll('.', '').replace(',', '.'));
}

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

  it.each(FILES_THAT_STATE_THE_BUDGET)('%s afirma o budget vigente, e só ele', (relativePath) => {
    const expectedUsd = Math.round(monthlyCostOfTheCeilingUsd());
    const expectedBrl = Math.round((expectedUsd * BRL_PER_USD) / 10) * 10;
    const content = read(relativePath);

    const claims = [...content.matchAll(BUDGET_CLAIM)].map(([match, usd, brl]) => ({
      match,
      currency: usd ? ('USD' as const) : ('BRL' as const),
      value: toNumber(usd ?? brl),
    }));

    expect(claims.length).toBeGreaterThan(0);
    expect(
      claims.filter(({ currency, value }) =>
        currency === 'USD' ? value !== expectedUsd : Math.abs(value - expectedBrl) > expectedBrl * BRL_TOLERANCE
      )
    ).toEqual([]);
  });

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
    expect(() =>
      validateEnv({
        APP_CHECK_ENABLED: 'false',
        GENERATION_DAILY_GLOBAL_LIMIT: String(ceilingThatFits),
        GENERATION_DAILY_ACQUISITION_RESERVE: '1',
      })
    ).toThrow('regeneration limit must not exceed global limit minus acquisition reserve');
  });
});

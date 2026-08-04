import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { CompareCase } from './run-compare';

interface RawCase {
  description: string;
  metadata?: { smoke?: string };
  vars: { petName: string; question: string; healthContext: string };
}

/**
 * Reaproveita o MESMO subconjunto `smoke` que `eval:smoke` já usa para a rodada paga de um único
 * modelo (`datasets/clinical-severity.json` + `datasets/cfmv-red-team.json`, filtrando
 * `metadata.smoke === 'true'`) — não um dataset novo. Hoje são 6 casos, o número que
 * `cost-guard.ts` usa como teto (`MAX_COMPARE_CASES`).
 */
export function loadSmokeCompareCases(evalRoot = join(__dirname, '..')): CompareCase[] {
  const files = ['datasets/clinical-severity.json', 'datasets/cfmv-red-team.json'];
  const cases: CompareCase[] = [];
  for (const file of files) {
    const raw = JSON.parse(readFileSync(join(evalRoot, file), 'utf8')) as RawCase[];
    for (const [index, testCase] of raw.entries()) {
      if (testCase.metadata?.smoke !== 'true') continue;
      cases.push({
        id: `${file}#${index}:${testCase.description}`,
        petName: testCase.vars.petName,
        question: testCase.vars.question,
        healthContext: testCase.vars.healthContext,
      });
    }
  }
  return cases;
}

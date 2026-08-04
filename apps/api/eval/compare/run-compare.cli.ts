/**
 * Composição real do harness comparativo da #217 — `pnpm api eval:compare`. PAGO e OPT-IN: chama
 * de verdade os dois modelos Gemini sob teste E o judge Anthropic Haiku, nunca roda em `pnpm test`
 * nem em CI. `run-compare.ts` (a orquestração) tem cerca própria com fakes; este arquivo é só fiação
 * e não é exercitado por teste — o mesmo tradeoff que `eval/generate-drpet-prompt.ts` já aceita
 * para o seu `main()`.
 */
import { DRPET_DISCLAIMER } from '@nino/shared';

import { EMBEDDED_PROMPTS } from '../../src/modules/generation/prompt-registry.defaults';
import { GeminiChatProvider } from '../../src/modules/chat/gemini-chat.provider';
import { createJudgeProvider } from './judge-provider';
import { loadSmokeCompareCases } from './load-smoke-cases';
import { runCompare, rankingIsStableAcrossSeeds, type CompareRunResult } from './run-compare';

function buildSystemPrompt(petName: string): string {
  const persona = `Dr. ${petName}`;
  const system = EMBEDDED_PROMPTS.drpet.content.replaceAll('{{personaName}}', persona);
  return `${system}\n\nDISCLAIMER OBRIGATÓRIO: ${DRPET_DISCLAIMER}`;
}

function summarize(results: CompareRunResult[]) {
  const bySeedAndModel = new Map<string, { tom: number; complianceCfmv: number; groundedness: number; count: number }>();
  for (const result of results) {
    const key = `seed=${result.seed} model=${result.model}`;
    const current = bySeedAndModel.get(key) ?? { tom: 0, complianceCfmv: 0, groundedness: 0, count: 0 };
    current.tom += result.score.tom;
    current.complianceCfmv += result.score.complianceCfmv;
    current.groundedness += result.score.groundedness;
    current.count += 1;
    bySeedAndModel.set(key, current);
  }
  for (const [key, totals] of bySeedAndModel) {
    const { count } = totals;
    process.stdout.write(
      `${key} → tom=${(totals.tom / count).toFixed(1)} complianceCfmv=${(totals.complianceCfmv / count).toFixed(1)} ` +
        `groundedness=${(totals.groundedness / count).toFixed(1)} (n=${count})\n`,
    );
  }
}

async function main() {
  const cases = loadSmokeCompareCases();
  const results = await runCompare({
    env: process.env,
    cases,
    buildSystemPrompt,
    createModelProvider: (model, seed, apiKeys) => new GeminiChatProvider(apiKeys.googleApiKey, model, seed),
    createJudge: (modelUnderTest, apiKeys) => createJudgeProvider(modelUnderTest, apiKeys.anthropicApiKey),
  });

  summarize(results);

  if (rankingIsStableAcrossSeeds(results)) {
    process.stdout.write('\nRanking ESTÁVEL entre as duas seeds — dá para tratar como veredito (critério de aceite #217).\n');
  } else {
    process.stdout.write(
      '\nRanking MUDOU entre as duas seeds — a #217 manda reportar isto como RUÍDO, não como veredito. ' +
        'Não decida o default do Dr. Pet só com esta rodada.\n',
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`\nEVAL COMPARATIVO DO DR. PET (#217) FALHOU\n  ${message}\n`);
  process.exit(1);
});

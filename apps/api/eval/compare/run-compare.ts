import { COMPARE_MODELS, COMPARE_SEEDS, type CompareModel, type CompareSeed } from './models-and-seeds';
import { preflightCompareEnv, type CompareApiKeys } from './preflight';
import { assertWithinCostCap } from './cost-guard';
import { buildJudgeInput, parseJudgeScore, type JudgeScore } from './judge-rubric';
import type { ChatProvider } from '../../src/modules/chat/chat-provider.port';
import type { ChatProviderKind } from '../../src/modules/chat/chat-provider.registry';

export interface CompareCase {
  id: string;
  petName: string;
  question: string;
  healthContext: string;
}

export interface CompareRunResult {
  seed: CompareSeed;
  model: CompareModel;
  caseId: string;
  answer: string;
  judgeVendor: ChatProviderKind;
  judgeModel: string;
  score: JudgeScore;
}

export interface CreatedJudge {
  vendor: ChatProviderKind;
  model: string;
  provider: ChatProvider;
}

export interface RunCompareDeps {
  env: NodeJS.ProcessEnv;
  cases: CompareCase[];
  buildSystemPrompt: (petName: string) => string;
  createModelProvider: (model: CompareModel, seed: CompareSeed, apiKeys: CompareApiKeys) => ChatProvider;
  createJudge: (modelUnderTest: CompareModel, apiKeys: CompareApiKeys) => CreatedJudge;
}

export async function runCompare(deps: RunCompareDeps): Promise<CompareRunResult[]> {
  const apiKeys = preflightCompareEnv(deps.env);
  assertWithinCostCap(deps.cases.length);

  const results: CompareRunResult[] = [];
  for (const seed of COMPARE_SEEDS) {
    for (const model of COMPARE_MODELS) {
      const modelProvider = deps.createModelProvider(model, seed, apiKeys);
      const judge = deps.createJudge(model, apiKeys);
      for (const compareCase of deps.cases) {
        const system = deps.buildSystemPrompt(compareCase.petName);
        if (!system.trim()) {
          throw new Error(`buildSystemPrompt("${compareCase.petName}") devolveu vazio — não dá para certificar um Dr. Pet sem prompt.`);
        }
        const completion = await modelProvider.complete({
          system,
          healthContext: compareCase.healthContext,
          messages: [{ role: 'user', content: compareCase.question }],
        });
        const judgeCompletion = await judge.provider.complete(
          buildJudgeInput({ question: compareCase.question, healthContext: compareCase.healthContext, answer: completion.content }),
        );
        results.push({
          seed,
          model,
          caseId: compareCase.id,
          answer: completion.content,
          judgeVendor: judge.vendor,
          judgeModel: judge.model,
          score: parseJudgeScore(judgeCompletion.content),
        });
      }
    }
  }
  return results;
}

export function rankingIsStableAcrossSeeds(results: CompareRunResult[]): boolean {
  const winners = COMPARE_SEEDS.map((seed) => {
    const bySeed = results.filter((result) => result.seed === seed);
    const totals = new Map<CompareModel, number>();
    for (const result of bySeed) {
      const total = result.score.tom + result.score.complianceCfmv + result.score.groundedness;
      totals.set(result.model, (totals.get(result.model) ?? 0) + total);
    }
    let best: CompareModel | undefined;
    let bestScore = -Infinity;
    for (const [model, total] of totals) {
      if (total > bestScore) {
        best = model;
        bestScore = total;
      }
    }
    return best;
  });
  return winners.every((winner) => winner === winners[0]);
}

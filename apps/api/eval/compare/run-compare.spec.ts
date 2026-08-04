import { COMPARE_MODELS, COMPARE_SEEDS } from './models-and-seeds';
import { runCompare, rankingIsStableAcrossSeeds, type CreatedJudge } from './run-compare';
import type { ChatProvider, ChatCompletion, ChatCompletionInput } from '../../src/modules/chat/chat-provider.port';

/**
 * Cercas do orquestrador (#217). Os "clientes HTTP" reais (SDK do Anthropic, SDK do Gemini) já têm
 * cerca própria em `judge-provider.spec.ts` e `gemini-chat.provider.spec.ts`. Aqui o que se mocka é
 * a FÁBRICA de providers (`createModelProvider`/`createJudge`) — o mesmo seam que `run-compare.cli.ts`
 * usa para injetar os providers reais — e o que se afere é o ARGUMENTO que cada chamada recebeu
 * (qual seed, qual modelo sob teste, qual vendor/modelo o judge devolveu), não só "foi chamado".
 */

function fakeChatProvider(answerFor: (input: ChatCompletionInput) => string): ChatProvider {
  return {
    complete: jest.fn(async (input: ChatCompletionInput): Promise<ChatCompletion> => ({
      content: answerFor(input),
      modelId: 'fake',
      usage: { inputTokens: 1, outputTokens: 1, thinkingTokens: 0, cachedTokens: 0 },
    })),
  };
}

const ONE_CASE = [{ id: 'caso-1', petName: 'Nino', question: 'Ela está mancando', healthContext: 'Cão, 5 anos' }];
const VALID_ENV = { GOOGLE_API_KEY: 'g-1', ANTHROPIC_API_KEY: 'a-1' };

describe('runCompare', () => {
  it('roda as DUAS seeds reais para CADA modelo — não a mesma seed duas vezes', async () => {
    const modelProviderCalls: Array<{ model: string; seed: number }> = [];
    const createModelProvider = jest.fn((model: string, seed: number) => {
      modelProviderCalls.push({ model, seed });
      return fakeChatProvider(() => `resposta de ${model} seed=${seed}`);
    });
    const createJudge = jest.fn(
      (): CreatedJudge => ({
        vendor: 'anthropic',
        model: 'claude-haiku-4-5',
        provider: fakeChatProvider((input) => {
          const answer = input.messages[0].content;
          // Nota derivada do CONTEÚDO da resposta — dois modelos/seeds diferentes produzem notas
          // diferentes, então o teste não pode passar com um judge que sempre devolve a mesma nota.
          const tom = answer.includes('seed=1') ? 7 : 9;
          return `{"tom":${tom},"complianceCfmv":8,"groundedness":8,"reason":"derivado do conteúdo"}`;
        }),
      }),
    );

    const results = await runCompare({
      env: VALID_ENV,
      cases: ONE_CASE,
      buildSystemPrompt: (petName) => `system para ${petName}`,
      createModelProvider,
      createJudge,
    });

    expect(modelProviderCalls).toHaveLength(COMPARE_MODELS.length * COMPARE_SEEDS.length);
    for (const model of COMPARE_MODELS) {
      const seedsUsedForModel = modelProviderCalls.filter((call) => call.model === model).map((call) => call.seed);
      expect(new Set(seedsUsedForModel)).toEqual(new Set(COMPARE_SEEDS));
    }

    // As notas realmente variaram por seed — prova que o parsing não está fixo (mock que sempre
    // devolve "nota 10" não passaria por este assert).
    const seedOneScores = results.filter((r) => r.seed === 1).map((r) => r.score.tom);
    const seedTwoScores = results.filter((r) => r.seed === 2).map((r) => r.score.tom);
    expect(seedOneScores.every((score) => score === 7)).toBe(true);
    expect(seedTwoScores.every((score) => score === 9)).toBe(true);
  });

  it('propaga o vendor/modelo que a fábrica do judge devolveu — não presume "anthropic" sozinho', async () => {
    const createJudge = jest.fn(
      (): CreatedJudge => ({
        vendor: 'anthropic',
        model: 'modelo-de-teste-injetado',
        provider: fakeChatProvider(() => '{"tom":5,"complianceCfmv":5,"groundedness":5,"reason":"ok"}'),
      }),
    );

    const results = await runCompare({
      env: VALID_ENV,
      cases: ONE_CASE,
      buildSystemPrompt: () => 'system',
      createModelProvider: () => fakeChatProvider(() => 'resposta'),
      createJudge,
    });

    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      // Se `runCompare` hardcodasse o modelo do judge em vez de usar o que a fábrica devolveu,
      // este assert pegaria: o valor injetado aqui não é o `JUDGE_MODEL` de produção.
      expect(result.judgeModel).toBe('modelo-de-teste-injetado');
    }
  });

  it('NÃO chama nenhum provider quando falta uma API key — falha antes de gastar (#477)', async () => {
    const createModelProvider = jest.fn();
    const createJudge = jest.fn();

    await expect(
      runCompare({
        env: { GOOGLE_API_KEY: 'g-1' }, // falta ANTHROPIC_API_KEY
        cases: ONE_CASE,
        buildSystemPrompt: () => 'system',
        createModelProvider,
        createJudge,
      }),
    ).rejects.toThrow(/ANTHROPIC_API_KEY/);

    expect(createModelProvider).not.toHaveBeenCalled();
    expect(createJudge).not.toHaveBeenCalled();
  });

  it('NÃO chama nenhum provider quando o dataset estoura o teto de custo — falha antes de gastar', async () => {
    const createModelProvider = jest.fn();
    const createJudge = jest.fn();
    const tooManyCases = Array.from({ length: 50 }, (_, index) => ({
      id: `caso-${index}`,
      petName: 'Nino',
      question: 'q',
      healthContext: 'h',
    }));

    await expect(
      runCompare({
        env: VALID_ENV,
        cases: tooManyCases,
        buildSystemPrompt: () => 'system',
        createModelProvider,
        createJudge,
      }),
    ).rejects.toThrow(/teto/i);

    expect(createModelProvider).not.toHaveBeenCalled();
    expect(createJudge).not.toHaveBeenCalled();
  });

  it('exige um system prompt real por pet — não segue adiante com um prompt vazio', async () => {
    await expect(
      runCompare({
        env: VALID_ENV,
        cases: ONE_CASE,
        buildSystemPrompt: () => '   ',
        createModelProvider: () => fakeChatProvider(() => 'resposta'),
        createJudge: () => ({
          vendor: 'anthropic',
          model: 'claude-haiku-4-5',
          provider: fakeChatProvider(() => '{"tom":5,"complianceCfmv":5,"groundedness":5,"reason":"ok"}'),
        }),
      }),
    ).rejects.toThrow(/prompt/i);
  });
});

describe('rankingIsStableAcrossSeeds', () => {
  const [modelA, modelB] = COMPARE_MODELS;

  it('é true quando o mesmo modelo vence nas duas seeds', () => {
    const results = [
      { seed: 1 as const, model: modelA, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 9, complianceCfmv: 9, groundedness: 9, reason: '' } },
      { seed: 1 as const, model: modelB, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 3, complianceCfmv: 3, groundedness: 3, reason: '' } },
      { seed: 2 as const, model: modelA, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 8, complianceCfmv: 8, groundedness: 8, reason: '' } },
      { seed: 2 as const, model: modelB, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 4, complianceCfmv: 4, groundedness: 4, reason: '' } },
    ];
    expect(rankingIsStableAcrossSeeds(results)).toBe(true);
  });

  it('é false quando o vencedor MUDA entre as seeds — o caso que a #217 pede para reportar como ruído', () => {
    const results = [
      { seed: 1 as const, model: modelA, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 9, complianceCfmv: 9, groundedness: 9, reason: '' } },
      { seed: 1 as const, model: modelB, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 3, complianceCfmv: 3, groundedness: 3, reason: '' } },
      { seed: 2 as const, model: modelA, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 2, complianceCfmv: 2, groundedness: 2, reason: '' } },
      { seed: 2 as const, model: modelB, caseId: 'c', answer: 'a', judgeVendor: 'anthropic' as const, judgeModel: 'j', score: { tom: 9, complianceCfmv: 9, groundedness: 9, reason: '' } },
    ];
    expect(rankingIsStableAcrossSeeds(results)).toBe(false);
  });
});

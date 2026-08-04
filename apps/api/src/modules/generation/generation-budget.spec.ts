import {
  classifyGenerationBucket,
  effectiveProFullLimit,
  generationBudgetExhaustion,
  isProFullBudgetExhausted,
  type GenerationBudgetLimits,
} from './generation-budget';

const limits: GenerationBudgetLimits = { global: 25, acquisitionReserve: 15, regeneration: 10 };

describe('generation budget buckets', () => {
  it('classifica a primeira geração como aquisição e as seguintes como regeração', () => {
    expect(classifyGenerationBucket(false)).toBe('acquisition');
    expect(classifyGenerationBucket(true)).toBe('regeneration');
  });

  it('regeração esgota o teto próprio mesmo com saldo global sobrando', () => {
    const usage = { global: 10, acquisition: 0, regeneration: 10 };

    expect(generationBudgetExhaustion('regeneration', usage, 1, limits)).toEqual({
      bucket: 'regeneration',
      code: 'generation_regeneration_quota_exhausted',
      limit: 10,
    });
  });

  it('aquisição usa a capacidade ociosa da regeração até o teto global', () => {
    const usage = { global: 24, acquisition: 24, regeneration: 0 };

    expect(generationBudgetExhaustion('acquisition', usage, 1, limits)).toBeNull();
    expect(generationBudgetExhaustion('acquisition', usage, 2, limits)).toEqual({
      bucket: 'acquisition',
      code: 'generation_acquisition_quota_exhausted',
      limit: 25,
    });
  });
});

describe('isenção da segunda tentativa guiada (#361)', () => {
  const limits = { global: 25, acquisitionReserve: 15, regeneration: 10 };

  it('sem geração anterior continua aquisição, mesmo com isenção concedida', () => {
    expect(classifyGenerationBucket(false, true)).toBe('acquisition');
  });

  it('com geração anterior e SEM isenção continua regeração', () => {
    expect(classifyGenerationBucket(true, false)).toBe('regeneration');
  });

  /**
   * §10.6 da spec do onboarding v2: quando o cartoon não parece o pet, pedir outra foto é
   * conserto, não capricho. Cobrar a cota de regeração puniria justamente quem já recebeu um
   * resultado ruim.
   */
  it('com geração anterior E isenção vira exempt', () => {
    expect(classifyGenerationBucket(true, true)).toBe('exempt');
  });

  it('exempt NÃO consome o teto de regeração, mesmo com o balde esgotado', () => {
    const usage = { global: 12, acquisition: 0, regeneration: 10 };
    expect(generationBudgetExhaustion('regeneration', usage, 1, limits)).not.toBeNull();
    expect(generationBudgetExhaustion('exempt', usage, 1, limits)).toBeNull();
  });

  /**
   * A isenção dispensa o balde, JAMAIS o global. O global é o freio de dinheiro; uma isenção que
   * furasse ele viraria caminho para gastar sem limite.
   */
  it('exempt continua respeitando o teto GLOBAL', () => {
    const usage = { global: 25, acquisition: 0, regeneration: 0 };
    const exhaustion = generationBudgetExhaustion('exempt', usage, 1, limits);
    expect(exhaustion).toMatchObject({ bucket: 'exempt', limit: 25 });
  });
});

describe('lote Pro — set completo (#111)', () => {
  // Sem `proFull` explícito, o teto do balde é ZERO — quem já constrói `GenerationBudgetLimits`
  // sem saber deste campo (scripts de ops, testes antigos) não herda espaço por omissão.
  it('ausência de `proFull` desliga o balde, mesmo com o global inteiro livre', () => {
    const limitsSemProFull: GenerationBudgetLimits = { global: 200, acquisitionReserve: 15, regeneration: 10 };
    expect(effectiveProFullLimit(limitsSemProFull)).toBe(0);
    expect(isProFullBudgetExhausted({ global: 0, proFull: 0 }, 1, limitsSemProFull)).toBe(true);
  });

  /**
   * O achado do Sherlock na #111: o lote pago não pode comer o pool que sustenta a aquisição
   * anônima e a regeração/mini-set do funil gratuito. `effectiveProFullLimit` reserva os MESMOS
   * números que já protegem os outros dois baldes antes de abrir espaço para o Pro.
   */
  it('reserva acquisitionReserve + regeneration do global antes de abrir espaço pro lote Pro', () => {
    const limitsComProFull: GenerationBudgetLimits = {
      global: 200, acquisitionReserve: 15, regeneration: 10, proFull: 1_000,
    };
    // headroom = 200 - 15 - 10 = 175, mesmo o teto próprio pedindo 1000.
    expect(effectiveProFullLimit(limitsComProFull)).toBe(175);
  });

  it('nunca produz teto negativo mesmo com global menor que a soma das reservas', () => {
    const limitsApertados: GenerationBudgetLimits = {
      global: 10, acquisitionReserve: 15, regeneration: 10, proFull: 20,
    };
    expect(effectiveProFullLimit(limitsApertados)).toBe(0);
  });

  it('exaustão do lote Pro é independente da regeração — o mini-set não sente o lote pago', () => {
    const limitsComProFull: GenerationBudgetLimits = {
      global: 200, acquisitionReserve: 15, regeneration: 10, proFull: 20,
    };
    // Regeração TOTALMENTE esgotada (10/10) não deveria impedir nem ser impedida pelo lote Pro,
    // que é contado num balde separado.
    expect(isProFullBudgetExhausted({ global: 50, proFull: 4 }, 4, limitsComProFull)).toBe(false);
    expect(isProFullBudgetExhausted({ global: 50, proFull: 20 }, 4, limitsComProFull)).toBe(true);
  });

  it('continua respeitando o teto GLOBAL mesmo com o balde próprio livre', () => {
    const limitsComProFull: GenerationBudgetLimits = {
      global: 200, acquisitionReserve: 15, regeneration: 10, proFull: 100,
    };
    expect(isProFullBudgetExhausted({ global: 199, proFull: 0 }, 4, limitsComProFull)).toBe(true);
  });
});

import type { GenerationQuotaErrorCode } from '@nino/shared';

/**
 * `exempt` é a segunda tentativa GUIADA depois de um rating de likeness negativo (§10.6 da spec do
 * onboarding v2, #361). O racional é que o erro foi NOSSO: quando o cartoon não parece o pet,
 * pedir outra foto é conserto, não capricho, e cobrar a cota de regeração puniria justamente quem
 * já recebeu um resultado ruim.
 *
 * Isento do contador de REGERAÇÃO, jamais do teto GLOBAL: o global é o freio de dinheiro, e uma
 * isenção que furasse ele viraria um caminho para gastar sem limite.
 */
export const GENERATION_BUDGET_BUCKETS = ['acquisition', 'regeneration', 'exempt'] as const;
export type GenerationBudgetBucket = (typeof GENERATION_BUDGET_BUCKETS)[number];

export interface GenerationBudgetLimits {
  global: number;
  acquisitionReserve: number;
  regeneration: number;
  /**
   * Teto do lote Pro (set completo, #111). OPCIONAL de propósito: quem já constrói
   * `GenerationBudgetLimits` sem saber deste balde (testes antigos, scripts de ops) não precisa
   * mudar — `effectiveProFullLimit` trata a ausência como zero, o que DESLIGA o lote pago em vez
   * de deixá-lo herdar espaço por omissão. Nenhuma chamada nova ao balde global fica de graça.
   */
  proFull?: number;
}

/**
 * Os tetos JUNTO com o instante em que a contagem do dia começa (#399).
 *
 * Os dois andam juntos porque a alavanca de campanha mexe nos dois ao mesmo tempo: elevar o teto
 * sem poder zerar o contador não resolve o caso que originou a issue (o Paulo bateu no limite e
 * queria voltar a testar AGORA), e zerar o contador sem teto novo é generosidade sem freio. Passar
 * um objeto só também impede o erro de atualizar um caminho de admissão e esquecer o outro: o tipo
 * quebra a compilação em todos.
 */
export interface GenerationQuotaWindow {
  limits: GenerationBudgetLimits;
  /** Início da janela de contagem. 00:00 UTC, salvo campanha com reset emitido hoje. */
  since: Date;
}

export interface GenerationBudgetUsage {
  global: number;
  acquisition: number;
  regeneration: number;
}

/** Baldes que consomem cota própria. `exempt` fica de fora por definição. */
export type CountedBudgetBucket = Exclude<GenerationBudgetBucket, 'exempt'>;

export interface GenerationBudgetExhaustion {
  bucket: GenerationBudgetBucket;
  code: GenerationQuotaErrorCode;
  limit: number;
}

export function classifyGenerationBucket(
  hasPreviousGeneration: boolean,
  /**
   * Concedida pelo SERVIDOR a partir do rating negativo já gravado — nunca por parâmetro do
   * cliente. Se viesse do corpo da requisição, seria bypass gratuito do teto: bastaria mandar a
   * flag para regerar de graça para sempre.
   */
  isGuidedRetry = false,
): GenerationBudgetBucket {
  if (!hasPreviousGeneration) return 'acquisition';
  return isGuidedRetry ? 'exempt' : 'regeneration';
}

/**
 * O teto de regeração que REALMENTE vale: o configurado, ou o que sobra do global depois da
 * reserva de aquisição — o que for menor.
 *
 * Existe como função exportada porque o script de ops precisa mostrar exatamente este número. Com
 * os defaults os dois coincidem em 10, e por coincidência qualquer exibição parecia certa; o dia
 * em que deixassem de coincidir seria o dia em que o operador leria um teto e o servidor aplicaria
 * outro, decidindo campanha em cima de um número que não existe.
 */
export function effectiveRegenerationLimit(limits: GenerationBudgetLimits): number {
  return Math.min(limits.regeneration, limits.global - limits.acquisitionReserve);
}

/**
 * O teto que REALMENTE vale para o set completo Pro (#111): o configurado, ou o que sobra do
 * global depois de reservar `acquisitionReserve + regeneration` — os MESMOS números que já
 * protegem a aquisição anônima e a regeração/mini-set do funil gratuito, não uma segunda régua
 * que possa divergir da primeira. É a resposta direta ao achado do Sherlock na #111: o lote pago
 * de um assinante não pode zerar, num único dia, o orçamento que sustenta o hook viral de
 * aquisição. `Math.max(0, …)` porque limites configurados sem essa relação em mente (dev, testes
 * antigos) não podem produzir um teto NEGATIVO — negativo aqui significa "sempre exaurido", não
 * "com crédito".
 */
export function effectiveProFullLimit(limits: GenerationBudgetLimits): number {
  return Math.max(0, Math.min(limits.proFull ?? 0, limits.global - limits.acquisitionReserve - limits.regeneration));
}

/**
 * Checagem dedicada, fora da união `GenerationBudgetBucket`/`GenerationQuotaErrorCode`: o lote Pro
 * nunca é admitido por uma requisição do CLIENTE (quem dispara é o webhook do RevenueCat), então
 * não existe 429 de cliente para este balde — misturá-lo em `generationBudgetExhaustion` obrigaria
 * a inventar um `code` de wire que nenhuma tela vai renderizar.
 */
export function isProFullBudgetExhausted(
  usage: { global: number; proFull: number },
  requestedUnits: number,
  limits: GenerationBudgetLimits,
): boolean {
  return (
    usage.global + requestedUnits > limits.global ||
    usage.proFull + requestedUnits > effectiveProFullLimit(limits)
  );
}

export function generationBudgetExhaustion(
  bucket: GenerationBudgetBucket,
  usage: GenerationBudgetUsage,
  requestedUnits: number,
  limits: GenerationBudgetLimits,
): GenerationBudgetExhaustion | null {
  // A isenção dispensa o balde, não o global: passar do teto global é gastar dinheiro que não
  // existe, e isso vale para todo mundo.
  if (bucket === 'exempt') {
    if (usage.global + requestedUnits > limits.global) {
      return { bucket, code: 'generation_acquisition_quota_exhausted', limit: limits.global };
    }
    return null;
  }
  const limit = bucket === 'acquisition' ? limits.global : effectiveRegenerationLimit(limits);
  if (usage.global + requestedUnits > limits.global || usage[bucket] + requestedUnits > limit) {
    return {
      bucket,
      code: bucket === 'acquisition'
        ? 'generation_acquisition_quota_exhausted'
        : 'generation_regeneration_quota_exhausted',
      limit,
    };
  }
  return null;
}

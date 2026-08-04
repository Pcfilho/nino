import {
  isGenerationGuardErrorCode,
  type GenerationJobErrorCode,
  type GenerationJobStage,
  type GenerationQuotaError,
  type GenerationTooManyRequests,
  type NinoPose,
} from '@nino/shared';

import {
  guardRetryCopyKeys,
  guardRetryReason,
  guidedRetryBodyKey,
  type GuidedRetryReason,
} from './guidedRetry';

// #293: o app só mostrava falha genérica (às vezes texto cru de dev vazando pra UI) — sem
// status, sem causa, impossível diagnosticar olhando a tela. Este módulo separa OS TRÊS
// ESTÁGIOS que hoje colapsam no mesmo aviso (enqueue: POST falhou antes de existir job; poll:
// GET do status falhou, sem sinal nenhum sobre o job em si; job: o pipeline rodou e falhou de
// verdade) e mapeia pra mensagens acionáveis via `t()`, mantendo a mensagem crua (`message`)
// separada — ela vai pro Sentry/analytics, nunca pra tela.
export const GENERATION_FAILURE_STAGES = ['enqueue', 'poll', 'job'] as const;
export type GenerationFailureStage = (typeof GENERATION_FAILURE_STAGES)[number];

export const GENERATION_ERROR_PRESENTATIONS = ['banner', 'system', 'mascot'] as const;
export type GenerationErrorPresentation = (typeof GENERATION_ERROR_PRESENTATIONS)[number];

export interface GenerationFailure {
  stage: GenerationFailureStage;
  /** Status HTTP do enqueue/poll; `null` no estágio `job` (falha de negócio, não de transporte)
   * ou quando a própria requisição não completou (erro de rede). */
  status: number | null;
  /** Elo com os logs do Cloud Run. Está em todo corpo de erro das rotas de geração
   * (`docs/backend/generation-funnel-contract.md` §5); `null` quando a requisição nem completou. */
  requestId: string | null;
  /** Mensagem crua da API/rede — não traduzida, não mostrada direto na UI (só Sentry/track). */
  message: string;
  /**
   * #344: os DOIS 429 do funil, já discriminados pelo helper compartilhado
   * (`classifyGenerationTooManyRequests`, contrato §3.3). `null` quando não é 429 **ou** quando o
   * corpo não casa com nenhum dos dois formatos conhecidos — nesse caso a tela cai no degradado
   * genérico (`too-many-requests`) em vez de adivinhar um balde.
   *
   * - `{ kind: 'quota' }` → tem `code`/`bucket`/`limit`. Esperar NÃO resolve (janela UTC diária).
   * - `{ kind: 'rate-limit' }` → sem `code`. Esperar resolve. É o muro mais provável em produção
   *   (burst 3/min contra cap diário de 200, contrato §3.4).
   */
  tooManyRequests: GenerationTooManyRequests | null;
  /**
   * Segundos do header `Retry-After-generation` (sufixo do throttler nomeado, NÃO o `Retry-After`
   * padrão). **Telemetria, nunca copy**: a spec-06 §10.4 proíbe prometer tempo de retorno, então
   * este número não pode ser impresso na tela.
   */
  retryAfterSeconds: number | null;
  /** `GenerationJobView.error` já estreitado pro conjunto conhecido (contrato §4); `null` fora do
   * estágio `job` ou quando o código é novo/desconhecido. `guard_*` = a foto é a causa (#342). */
  jobErrorCode: GenerationJobErrorCode | null;
  /** Estágio do pipeline no momento da falha (`reading`/`generating`/`cutting`), quando o poll o
   * trouxe. Em `failed` a API omite o campo (contrato §6), então costuma vir `null`. */
  jobStage: GenerationJobStage | null;
}

/**
 * #344: cada estado degradado é DESENHADO e tem identidade própria. `kind` vira testID
 * (`generation-error-state-<kind>`) e propriedade de analytics — nenhum deles vira string crua
 * na tela.
 */
export const GENERATION_DEGRADED_KINDS = [
  'unauthorized',
  'quota-acquisition',
  'quota-regeneration',
  'quota-session',
  'rate-limit',
  'too-many-requests',
  'invalid-photo',
  'job-photo',
  'job-pipeline',
  'server',
  'network',
] as const;
export type GenerationDegradedKind = (typeof GENERATION_DEGRADED_KINDS)[number];

export interface GenerationDegradedState {
  kind: GenerationDegradedKind;
  presentation: GenerationErrorPresentation;
  /** Chave do título; `null` quando a fala do Nino carrega o estado sozinha. */
  titleKey: string | null;
  /** Chave do corpo — a única string que vai pra tela. Nunca `failure.message`. */
  bodyKey: string;
  /** Pose do mascote (assets já no bundle; a #344 não gera arte nova). */
  expression: NinoPose;
  /**
   * `retry` só onde tentar de novo tem chance real de resolver. Cota estourada NÃO tem: a janela
   * vira à meia-noite UTC, e um botão que só reprova é promessa quebrada.
   */
  primaryAction: 'retry' | 'choose-photo' | 'back';
  /** Saída secundária "escolher outra foto" — só onde a foto é uma alavanca plausível. */
  showRetake: boolean;
  /**
   * #342: quando a FOTO é a causa, qual é a causa. Dá a fala específica ao Nino (`bodyKey` já vem
   * trocado por ela) e vira testID na tela. `null` em todo estado que não é a 2ª tentativa
   * guiada — inclusive `job-pipeline`, onde pedir outra foto não ajudaria.
   */
  guidedRetryReason: GuidedRetryReason | null;
}

const DEGRADED_STATES: Record<GenerationDegradedKind, GenerationDegradedState> = {
  unauthorized: {
    kind: 'unauthorized',
    presentation: 'system',
    titleKey: 'generation.error.unauthorizedTitle',
    bodyKey: 'generation.error.unauthorized',
    expression: 'resting',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  // O pior caso: primeira impressão de quem nunca viu o produto. O Nino assume e convida a voltar.
  'quota-acquisition': {
    kind: 'quota-acquisition',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaAcquisitionTitle',
    bodyKey: 'generation.error.quotaAcquisition',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  // Quem já teve o aha: a fala reconhece o que ele já levou.
  'quota-regeneration': {
    kind: 'quota-regeneration',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaRegenerationTitle',
    bodyKey: 'generation.error.quotaRegeneration',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'quota-session': {
    kind: 'quota-session',
    presentation: 'mascot',
    titleKey: 'generation.error.quotaSessionTitle',
    bodyKey: 'generation.error.quotaSession',
    expression: 'resting',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  // O muro mais comum em produção (contrato §3.4). Aqui esperar resolve de verdade, então o retry
  // fica — mas a copy não nomeia quantos segundos (spec-06 §10.4, lei 2).
  'rate-limit': {
    kind: 'rate-limit',
    presentation: 'mascot',
    titleKey: 'generation.error.rateLimitedTitle',
    bodyKey: 'generation.error.rateLimited',
    expression: 'pensando',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: false,
  },
  // 429 de formato desconhecido: degradado genérico, ainda desenhado. Sem retry — não dá pra saber
  // se insistir ajuda, e martelar um muro que não conhecemos é o pior dos dois mundos.
  'too-many-requests': {
    kind: 'too-many-requests',
    presentation: 'mascot',
    titleKey: 'generation.error.tooManyRequestsTitle',
    bodyKey: 'generation.error.tooManyRequests',
    expression: 'desculpas',
    primaryAction: 'back',
    guidedRetryReason: null,
    showRetake: false,
  },
  'invalid-photo': {
    kind: 'invalid-photo',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.invalidPhoto',
    expression: 'duvida',
    primaryAction: 'choose-photo',
    guidedRetryReason: null,
    showRetake: false,
  },
  // #342 fechou o TODO da #344: cada código de guard tem a SUA fala. `bodyKey` abaixo é a rede,
  // usada só se `@nino/shared` (dist, que o Metro resolve à parte) trouxer um código de guard novo
  // que este bundle ainda não conhece — melhor uma fala honesta e genérica que uma tela muda.
  'job-photo': {
    kind: 'job-photo',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.jobPhoto',
    expression: 'duvida',
    primaryAction: 'choose-photo',
    guidedRetryReason: null,
    showRetake: false,
  },
  'job-pipeline': {
    kind: 'job-pipeline',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.job',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: true,
  },
  server: {
    kind: 'server',
    presentation: 'mascot',
    titleKey: null,
    bodyKey: 'generation.error.server',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: true,
  },
  network: {
    kind: 'network',
    presentation: 'banner',
    titleKey: null,
    bodyKey: 'generation.error.network',
    expression: 'desculpas',
    primaryAction: 'retry',
    guidedRetryReason: null,
    showRetake: false,
  },
};

// Tipado pelo union de baldes do contrato (não `Record<string, …>`): um quarto balde no
// `@nino/shared` passa a ser erro de compilação AQUI, na declaração, em vez de virar um
// `undefined` silencioso na indexação lá embaixo.
const QUOTA_KIND_BY_BUCKET: Record<GenerationQuotaError['bucket'], GenerationDegradedKind> = {
  acquisition: 'quota-acquisition',
  regeneration: 'quota-regeneration',
  session: 'quota-session',
};

/**
 * #344 (a lei): nenhum 429 chega ao usuário como erro cru — em nenhum cenário. Toda falha do funil
 * resolve pra UM estado desenhado, inclusive as de formato desconhecido.
 */
export function classifyGenerationDegradedState(
  failure: GenerationFailure,
): GenerationDegradedState {
  if (failure.status === 429) {
    const verdict = failure.tooManyRequests;
    if (verdict?.kind === 'quota') return DEGRADED_STATES[QUOTA_KIND_BY_BUCKET[verdict.body.bucket]];
    if (verdict?.kind === 'rate-limit') return DEGRADED_STATES['rate-limit'];
    return DEGRADED_STATES['too-many-requests'];
  }

  if (failure.stage === 'job') {
    // #342: a escolha entre os DOIS discursos ("a foto é a causa" x "a culpa é nossa") é do helper
    // compartilhado — nenhuma tela lista códigos. Um código de guard que este bundle ainda não
    // conhece (dist do shared mais novo que o app publicado, cenário previsto no contrato §4)
    // continua no discurso CERTO, só que com a fala genérica: mandar quem tem problema de foto
    // pro "tenta de novo" reenfileiraria a MESMA foto reprovada e queimaria cota à toa.
    if (!isGenerationGuardErrorCode(failure.jobErrorCode)) return DEGRADED_STATES['job-pipeline'];
    const reason = guardRetryReason(failure.jobErrorCode);
    if (!reason) return DEGRADED_STATES['job-photo'];
    return {
      ...DEGRADED_STATES['job-photo'],
      bodyKey: guidedRetryBodyKey(reason),
      guidedRetryReason: reason,
    };
  }

  if (failure.status === 401 || failure.status === 403) return DEGRADED_STATES.unauthorized;
  if (failure.status === 400) return DEGRADED_STATES['invalid-photo'];
  // 5xx e status HTTP desconhecido são reveses da sessão; só `null` de enqueue/poll é rede.
  if (failure.status === null) return DEGRADED_STATES.network;
  return DEGRADED_STATES.server;
}

/** Todas as chaves de copy que o degradado pode renderizar — usada pelas cercas de teste.
 * Inclui as quatro falas de guard (#342): elas substituem o `bodyKey` de `job-photo` na tela. */
export function generationDegradedCopyKeys(): string[] {
  const stateKeys = GENERATION_DEGRADED_KINDS.flatMap((kind) => {
    const state = DEGRADED_STATES[kind];
    return state.titleKey ? [state.titleKey, state.bodyKey] : [state.bodyKey];
  });
  return [...stateKeys, ...guardRetryCopyKeys()];
}

/** Escolhe o peso visual da falha. O 429 saiu do balde "sistema" na #344: cota/burst estourados
 * são fala do Nino, não fronteira fria de plataforma (401/403 continuam sendo). */
export function classifyGenerationErrorPresentation(
  failure: GenerationFailure
): GenerationErrorPresentation {
  return classifyGenerationDegradedState(failure).presentation;
}

/** Chave i18n (`t()`) pra cada falha — nunca a `message` crua. */
export function classifyGenerationError(failure: GenerationFailure): string {
  return classifyGenerationDegradedState(failure).bodyKey;
}

// ── Rating: o mesmo funil, o mesmo 429 (revisão do PR #419) ───────────────────────────────────
// As rotas de rating também são estranguladas (`@Throttle({ generation: { limit: 20, ttl:
// 60_000 } })` + `GenerationThrottleGuard` em `generation.controller.ts`), e os hooks jogavam
// `rating falhou (${status})` direto no JSX do reveal — a mesma violação da lei da #344, num
// caminho que as cercas antigas não olhavam porque todas renderizavam a tela de falha (onde
// `portraitUrl` é null e os nós de rating nem existem).
//
// O status passa a viajar em CAMPO, não em string: a mensagem crua segue viva pro Sentry/track,
// e a tela só vê chave de i18n.

/** Falha de transporte das rotas de rating, com o status em campo próprio. */
export class RatingRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'RatingRequestError';
    this.status = status;
  }
}

export interface RatingDegradedState {
  /** Reusa o vocabulário do funil: um 429 no rating é a MESMA coisa que um 429 na geração. */
  kind: GenerationDegradedKind;
  /** Única string que vai pra tela, sempre via `t()`. */
  bodyKey: string;
}

/**
 * Copy do rating por estado degradado. Onde a fala do funil já serve (rede, contratempo do
 * servidor, app desatualizado) ela é reusada; onde ela fala de DESENHAR, o rating tem fala
 * própria — falhar em registrar uma opinião não é falhar em entregar o cartoon.
 *
 * O estado é deliberadamente pequeno: quem chegou aqui já tem o cartoon na mão, e o rating é pro
 * nosso dataset. Linha inline e discreta, nunca takeover.
 */
const RATING_BODY_KEY_BY_KIND: Record<GenerationDegradedKind, string> = {
  unauthorized: 'generation.error.unauthorized',
  // Os cinco 429 colapsam numa fala só: aqui o balde de cota não muda nada pro usuário, porque
  // ele não está pedindo desenho nenhum — só mandando opinião.
  'quota-acquisition': 'rating.error.tooFast',
  'quota-regeneration': 'rating.error.tooFast',
  'quota-session': 'rating.error.tooFast',
  'rate-limit': 'rating.error.tooFast',
  'too-many-requests': 'rating.error.tooFast',
  // 400/404 e os estados de job (inalcançáveis no rating, que não tem pipeline) caem no genérico.
  'invalid-photo': 'rating.error.generic',
  'job-photo': 'rating.error.generic',
  'job-pipeline': 'rating.error.generic',
  server: 'generation.error.server',
  network: 'generation.error.network',
};

/**
 * Resolve uma falha de rating pra UM estado desenhado. Passa pelo MESMO classificador do funil
 * (nada de classificação paralela), só trocando a copy onde a do funil não cabe.
 */
export function classifyRatingDegradedState(status: number | null): RatingDegradedState {
  const { kind } = classifyGenerationDegradedState({
    stage: 'enqueue',
    status,
    requestId: null,
    message: '',
    // O cliente de rating não lê o corpo do 429 (não há balde a distinguir), então todo 429 cai
    // no degradado genérico do classificador — que é exatamente o comportamento desejado.
    tooManyRequests: null,
    retryAfterSeconds: null,
    jobErrorCode: null,
    jobStage: null,
  });
  return { kind, bodyKey: RATING_BODY_KEY_BY_KIND[kind] };
}

/** Status de uma falha de rating: número quando veio resposta HTTP, `null` quando foi rede. */
export function ratingFailureStatus(error: unknown): number | null {
  return error instanceof RatingRequestError ? error.status : null;
}

/**
 * Todas as chaves de copy que a linha de erro do rating pode renderizar — usada pelas cercas de
 * teste. Inclui a do App Check, que desvia do classificador mas cai no MESMO nó de JSX.
 */
export function ratingDegradedCopyKeys(): string[] {
  return [...new Set([...Object.values(RATING_BODY_KEY_BY_KIND), 'capture.appCheckError'])];
}

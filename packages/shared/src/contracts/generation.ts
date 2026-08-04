import { z } from 'zod';
import { petSchema } from './pet';

/** Estilos do retrato "uau" (hook viral). Expandir vira pacote de estilo (backlog). */
export const GENERATION_STYLES = ['pixar', 'anime', 'aquarela', 'super-heroi'] as const;
export const generationStyleSchema = z.enum(GENERATION_STYLES);
export type GenerationStyle = z.infer<typeof generationStyleSchema>;

/** Status do job de geração (fonte de verdade no Postgres; mobile faz poll). */
export const GENERATION_STATUSES = ['queued', 'processing', 'done', 'failed'] as const;
export const generationStatusSchema = z.enum(GENERATION_STATUSES);
export type GenerationStatus = z.infer<typeof generationStatusSchema>;

export const GENERATION_JOB_STAGES = ['reading', 'generating', 'cutting'] as const;
export const generationJobStageSchema = z.enum(GENERATION_JOB_STAGES);
export type GenerationJobStage = z.infer<typeof generationJobStageSchema>;

export const GENERATION_MODES = ['single', 'set'] as const;
export const generationModeSchema = z.enum(GENERATION_MODES);
export type GenerationMode = z.infer<typeof generationModeSchema>;

/** Códigos estáveis dos 429 de geração; o mobile não deve interpretar `message`. */
export const GENERATION_QUOTA_ERROR_CODES = [
  'generation_acquisition_quota_exhausted',
  'generation_regeneration_quota_exhausted',
  'generation_session_quota_exhausted',
] as const;
export const generationQuotaErrorCodeSchema = z.enum(GENERATION_QUOTA_ERROR_CODES);
export type GenerationQuotaErrorCode = z.infer<typeof generationQuotaErrorCodeSchema>;
const generationQuotaErrorBaseSchema = z.object({
  statusCode: z.literal(429),
  error: z.literal('Too Many Requests'),
  limit: z.number().int().positive(),
  requestId: z.string().min(1).optional(),
});
export const generationQuotaErrorSchema = z.discriminatedUnion('code', [
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_acquisition_quota_exhausted'),
    bucket: z.literal('acquisition'),
  }),
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_regeneration_quota_exhausted'),
    bucket: z.literal('regeneration'),
  }),
  generationQuotaErrorBaseSchema.extend({
    code: z.literal('generation_session_quota_exhausted'),
    bucket: z.literal('session'),
  }),
]);
export type GenerationQuotaError = z.infer<typeof generationQuotaErrorSchema>;

/**
 * O OUTRO 429. As rotas de geração passam por dois muros independentes e com formatos
 * DIFERENTES, e confundi-los é a armadilha da #344:
 *
 * - **cota** (`generationQuotaErrorSchema`): cap diário, serializado no Postgres. Tem `code`,
 *   `bucket` e `limit`. Esperar de novo hoje não resolve — o balde vira à meia-noite UTC.
 * - **rate-limit** (este): burst do `@nestjs/throttler` (default 3/min por identidade). NÃO tem
 *   `code` — o `ThrottlerException` carrega só uma string, que o `GenerationExceptionFilter`
 *   normaliza para `message`. Aqui esperar resolve, e o header diz quanto.
 *
 * O header de espera é `Retry-After-generation` (segundos), com o sufixo do throttler nomeado —
 * NÃO o `Retry-After` padrão.
 */
export const GENERATION_RETRY_AFTER_HEADER = 'Retry-After-generation';
export const GENERATION_RATE_LIMIT_MESSAGE = 'ThrottlerException: Too Many Requests';
export const generationRateLimitErrorSchema = z.object({
  statusCode: z.literal(429),
  message: z.string().min(1),
  requestId: z.string().min(1).optional(),
});
export type GenerationRateLimitError = z.infer<typeof generationRateLimitErrorSchema>;

export type GenerationTooManyRequests =
  | { kind: 'quota'; body: GenerationQuotaError }
  | { kind: 'rate-limit'; body: GenerationRateLimitError };

/**
 * Discrimina os dois 429 a partir do corpo cru. `code` é o discriminador: só o muro de cota o
 * emite. Devolve `null` quando o corpo não casa com nenhum dos dois — nesse caso o cliente deve
 * cair no estado degradado genérico em vez de adivinhar (a lei da #344: nenhum 429 cru na tela).
 */
export function classifyGenerationTooManyRequests(body: unknown): GenerationTooManyRequests | null {
  const quota = generationQuotaErrorSchema.safeParse(body);
  if (quota.success) return { kind: 'quota', body: quota.data };
  const rateLimit = generationRateLimitErrorSchema.safeParse(body);
  if (rateLimit.success) return { kind: 'rate-limit', body: rateLimit.data };
  return null;
}

/**
 * #510: os corpos EXATOS que o atalho de teste (`GENERATION_TEST_HOOKS_ENABLED`,
 * `apps/api/src/modules/generation/generation-force-throttle.guard.ts`) força no lugar de um 429
 * real — sem esgotar cota nem gastar geração paga. Vivem aqui, não redigitados em cada teste,
 * porque a garantia que a #510 pede é que o corpo forçado seja BYTE A BYTE o mesmo que o schema
 * real aceita: se os dois lados (o guard que produz e os testes que verificam) apontarem para o
 * MESMO literal, um typo no formato vira erro de tipo aqui, não uma cerca verde testando um
 * formato que produção nunca emitiria.
 *
 * `limit` usa os defaults documentados em `config/env.ts`; a env real pode mudar o número, mas a
 * FORMA do corpo (campos presentes e discriminador `code`/`bucket`) é o que este atalho existe
 * para exercitar — é ela, não o número, que decide o balde em `generationErrors.ts` do mobile.
 */
export const GENERATION_FORCED_THROTTLE_BODIES = {
  burst: {
    statusCode: 429,
    message: GENERATION_RATE_LIMIT_MESSAGE,
  } satisfies GenerationRateLimitError,
  session: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_session_quota_exhausted',
    bucket: 'session',
    limit: 3,
  } satisfies GenerationQuotaError,
  acquisition: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_acquisition_quota_exhausted',
    bucket: 'acquisition',
    limit: 25,
  } satisfies GenerationQuotaError,
  regeneration: {
    statusCode: 429,
    error: 'Too Many Requests',
    code: 'generation_regeneration_quota_exhausted',
    bucket: 'regeneration',
    limit: 10,
  } satisfies GenerationQuotaError,
} as const;
export type GenerationForceThrottleKind = keyof typeof GENERATION_FORCED_THROTTLE_BODIES;
export const GENERATION_FORCE_THROTTLE_KINDS = Object.keys(
  GENERATION_FORCED_THROTTLE_BODIES,
) as GenerationForceThrottleKind[];

/** Expressões do pet-cartoon no teste do hook (ver #113). */
export const PET_EXPRESSIONS = ['heroi', 'feliz', 'soninho', 'celebracao', 'atento'] as const;
export const petExpressionSchema = z.enum(PET_EXPRESSIONS);
export type PetExpression = z.infer<typeof petExpressionSchema>;
export const MINI_SET_EXPRESSIONS = ['soninho', 'feliz', 'celebracao'] as const satisfies readonly PetExpression[];

/**
 * O set completo Pro (#111): todo slot de `PET_EXPRESSIONS` que não é o herói. `heroi` fica de
 * fora de propósito — ele já existe (o retrato que abriu o cartoon, tier caro) e o pipeline usa a
 * PRESENÇA da expressão nesta lista para decidir o modelo por imagem (`pipeline.generator.ts`:
 * `expression === 'heroi' ? this.model : 'flash'`); incluir `heroi` aqui pagaria o modelo caro de
 * novo à toa. O overlap com `MINI_SET_EXPRESSIONS` é deliberado: o set completo é a entrega
 * PRÓPRIA do Pro, não um complemento que depende de o tutor já ter recebido o mini-set gratuito.
 */
export const FULL_SET_EXPRESSIONS = ['feliz', 'soninho', 'celebracao', 'atento'] as const satisfies readonly PetExpression[];

export const setPortraitSchema = z.object({
  expression: petExpressionSchema,
  url: z.string().min(1),
});
export type SetPortrait = z.infer<typeof setPortraitSchema>;

export const generationPetIdentitySchema = petSchema.pick({
  species: true,
  breedGuess: true,
  baseColor: true,
  coatLength: true,
  earType: true,
  faceShape: true,
  confidence: true,
}).extend({
  species: z.enum(['dog', 'cat']),
});
export type GenerationPetIdentity = z.infer<typeof generationPetIdentitySchema>;

/**
 * Consentimento LGPD (#116) pra guardar a foto do tester + processá-la com IA de terceiros.
 * `policyVersion` é a versão do texto aceito (ver CONSENT_POLICY_VERSION no mobile) — bump
 * na copy invalida consentimentos antigos. Obrigatório no enqueue: sem consent = sem captura.
 */
export const consentSchema = z.object({
  acceptedAt: z.iso.datetime(),
  policyVersion: z.string().min(1),
});
export type Consent = z.infer<typeof consentSchema>;

/**
 * Contrato de enfileiramento. `petId` é opcional: o funil aha-first gera ANTES do
 * signup/pet (anônimo); o job é reclamado depois (ver data-model-v1.md).
 */
export const enqueueGenerationSchema = z.object({
  photo: z.string().min(1), // data-url base64 OU storage key (signed upload)
  style: generationStyleSchema.default('pixar'),
  petId: z.uuid().optional(),
  anonSessionId: z.string().min(1).optional(),
  consent: consentSchema,
  mode: generationModeSchema.default('single'),
});
export type EnqueueGeneration = z.infer<typeof enqueueGenerationSchema>;

export const GENERATION_FUNNEL_EVENTS = [
  'photo_uploaded',
  'generation_started',
  'generation_completed',
  'generation_failed',
  'set_viewed',
  'rating_submitted',
  'shared',
] as const;
export const generationFunnelEventSchema = z.enum(GENERATION_FUNNEL_EVENTS);

/**
 * Corpo do `POST /onboarding/signup-mini-set` (#366).
 *
 * `anonSessionId` é o id da sessão anônima que gerou o cartoon ANTES do signup. Mandá-lo aqui é o
 * que amarra aquela geração à conta recém-criada ("reclaim pós-signup", ADR 0003). Sem ele o job
 * do funil continua órfão: o mini-set não sai — silenciosamente, sem erro — e a retenção trata a
 * geração de um usuário convertido como anônima.
 *
 * O campo é OPCIONAL: quem chegou por outro caminho (já tinha conta, entrou por convite) não tem
 * sessão anônima. O servidor só reclama sessão AINDA NÃO reclamada e recente, então repetir o id
 * é inofensivo — e mandar o id de outra pessoa não move nada.
 */
export const signupMiniSetRequestSchema = z.object({
  // `nullish`, não `optional`: um cliente que serializa o campo ausente como `null` (`?? null`,
  // ou um JSON.stringify de objeto com a chave nula) é comum, e `optional()` REJEITA `null` — o
  // que transformaria "não tenho sessão anônima" num erro de validação.
  anonSessionId: z.string().min(1).max(64).nullish(),
});
export type SignupMiniSetRequest = z.infer<typeof signupMiniSetRequestSchema>;

/**
 * Por que `enqueued: 0` deu zero, quando `alreadyEvaluated` ainda é `false` (#494).
 *
 * Antes da #494 os dois motivos abaixo — "tenta depois" e "nunca vai sair" — chegavam ao cliente
 * como a MESMA resposta, e um app que segue a regra "marcador voltou → tenta de novo" podia
 * repetir para sempre num estado que jamais renderia presente. Os quatro literais são as quatro
 * saídas possíveis de `createSignupMiniSetsWithinDailyLimits` (`generation.repository.ts`) — cada
 * `continue`/`break` do laço mapeado 1:1 para uma reação diferente do cliente:
 *
 * | motivo | de onde sai | o cliente faz |
 * | --- | --- | --- |
 * | `no_eligible_pet` | tutor ainda não tem pet com `avatarUri` | tenta de novo depois que o pet ganhar avatar |
 * | `no_consented_source` | nenhuma geração original com consentimento para usar de base | nunca vai sair por este caminho — não insiste |
 * | `daily_quota` | cota do dia estourada (`break` no teto) | tenta de novo amanhã (UTC) |
 * | `already_delivered` | o pet elegível já tem um mini-set (`existing`) | não tenta mais para este pet |
 *
 * Só faz sentido junto de `enqueued: 0 && alreadyEvaluated: false` — os outros dois campos já
 * dizem tudo quando `enqueued > 0` (presente saiu) ou `alreadyEvaluated: true` (encerrado, nunca
 * mais vai enfileirar nada).
 */
export const SIGNUP_MINI_SET_SKIP_REASONS = [
  'no_eligible_pet',
  'no_consented_source',
  'daily_quota',
  'already_delivered',
] as const;
export const signupMiniSetSkipReasonSchema = z.enum(SIGNUP_MINI_SET_SKIP_REASONS);
export type SignupMiniSetSkipReason = z.infer<typeof signupMiniSetSkipReasonSchema>;

export const signupMiniSetResponseSchema = z.object({
  enqueued: z.number().int().nonnegative(),
  alreadyEvaluated: z.boolean(),
  /** Quantos jobs anônimos foram amarrados à conta nesta chamada. 0 é normal e não é erro. */
  reclaimed: z.number().int().nonnegative(),
  /**
   * Só presente quando `enqueued === 0 && alreadyEvaluated === false`: por que nada saiu DESTA
   * VEZ. Ausente nas outras combinações — não é `null`, a chave não existe (mesmo padrão de
   * `stage`/`requestId` no poll de geração, contrato §1.2).
   */
  reason: signupMiniSetSkipReasonSchema.optional(),
});
export type SignupMiniSetResponse = z.infer<typeof signupMiniSetResponseSchema>;

export const generationClientEventSchema = z.object({
  anonSessionId: z.string().min(1).optional(),
  event: z.enum(['set_viewed', 'shared']),
});
export type GenerationClientEvent = z.infer<typeof generationClientEventSchema>;

/**
 * Falhas do GUARD da vision: a foto é o problema, e **o usuário consegue resolver tirando outra**.
 * São as únicas falhas acionáveis do funil, e cada uma pede uma fala diferente do Nino na segunda
 * tentativa guiada (#342) — por isso chegam separadas, e não como um "deu erro" único.
 *
 * A classificação é derivada da razão que a vision devolve, mas o texto cru do provider NUNCA
 * cruza o wire: o servidor mapeia para um destes quatro literais estáveis antes de responder.
 */
export const GENERATION_GUARD_ERROR_CODES = [
  'guard_no_pet',              // não há pet nenhum na foto
  'guard_human_subject',       // o sujeito da foto é uma pessoa
  'guard_multiple_pets',       // mais de um pet — não dá para saber qual retratar
  'guard_pet_not_identifiable', // há um pet, mas borrado/escuro/pequeno/encoberto demais
] as const;
export const generationGuardErrorCodeSchema = z.enum(GENERATION_GUARD_ERROR_CODES);
export type GenerationGuardErrorCode = z.infer<typeof generationGuardErrorCodeSchema>;

/**
 * Conjunto EXAUSTIVO de `GenerationJobView.error` quando `status === 'failed'`. Medido:
 * `generation.service.ts` grava o campo em DOIS pontos — o catch de `processNext` (todos os
 * códigos abaixo, exceto o último) e `healIfStalled` (só `generation_stalled`, #506): o job
 * `processing` que não deu nenhum sinal de vida por tempo demais, porque a instância que o
 * processava morreu no meio do trabalho e não há Cloud Tasks (#509) pra retomá-lo.
 *
 * `generation_failed` e `generation_stalled` são os dois baldes do que sobra — falha de provider,
 * rede, bug, ou job morto. Diferente das `guard_*`, nenhum dos dois **é acionável pelo usuário**:
 * pedir outra foto não ajuda, e a saída honesta é "tenta de novo" ou "foi coisa nossa". Use
 * `isGenerationGuardErrorCode()` para escolher entre os dois discursos em vez de listar códigos na
 * tela — o app já trata qualquer código fora da lista de guard como o balde genérico
 * `job-pipeline` (retry + retake), então `generation_stalled` não precisou de copy própria.
 */
export const GENERATION_JOB_ERROR_CODES = [
  ...GENERATION_GUARD_ERROR_CODES,
  'qc_invalid_schema',
  'qc_empty_image',
  'qc_invalid_dimensions',
  'qc_missing_alpha',
  'qc_retry_budget_exhausted',
  'generation_failed',
  'generation_stalled',
] as const;

/** `true` quando a foto é a causa — o usuário pode consertar tirando outra (#342). */
export function isGenerationGuardErrorCode(
  code: string | null | undefined,
): code is GenerationGuardErrorCode {
  return generationGuardErrorCodeSchema.safeParse(code).success;
}
export const generationJobErrorCodeSchema = z.enum(GENERATION_JOB_ERROR_CODES);
export type GenerationJobErrorCode = z.infer<typeof generationJobErrorCodeSchema>;

/**
 * `error` segue `string` no wire de propósito: jobs antigos e códigos futuros não podem quebrar o
 * poll de um cliente já publicado. Use este narrowing para tratar o que se conhece e degradar o
 * resto, em vez de comparar strings soltas na tela.
 */
export function asGenerationJobErrorCode(
  error: string | null | undefined,
): GenerationJobErrorCode | null {
  const parsed = generationJobErrorCodeSchema.safeParse(error);
  return parsed.success ? parsed.data : null;
}

export const generationJobSchema = z.object({
  id: z.uuid(),
  status: generationStatusSchema,
  portraitUrl: z.string().nullable(),
  portraits: z.array(setPortraitSchema).nullable().default(null),
  error: z.string().nullable(),
  identity: generationPetIdentitySchema.nullable().default(null),
  requestId: z.string().min(1).optional(),
  stage: generationJobStageSchema.optional(),
});
export type GenerationJobView = z.infer<typeof generationJobSchema>;

/** Tags de feedback quando o veredito é negativo (multi-select livre). */
export const RATING_TAGS = ['cor-errada', 'focinho-diferente', 'raca-errada', 'uncanny', 'feio'] as const;
export const ratingTagSchema = z.enum(RATING_TAGS);
export const ratingVerdictSchema = z.enum(['legal', 'ruim']);

export const submitRatingSchema = z.object({
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema).default([]),
  note: z.string().max(500).optional(),
  anonSessionId: z.string().min(1).optional(),
});
export type SubmitRating = z.infer<typeof submitRatingSchema>;

export const ratingViewSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema),
});
export type RatingView = z.infer<typeof ratingViewSchema>;

export const setRatingSchema = z.object({
  anonSessionId: z.string().min(1).optional(),
  samePet: z.boolean(),
});
export type SetRating = z.infer<typeof setRatingSchema>;

export const setRatingViewSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  samePet: z.boolean(),
});
export type SetRatingView = z.infer<typeof setRatingViewSchema>;

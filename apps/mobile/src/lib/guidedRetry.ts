import { RATING_TAGS, isGenerationGuardErrorCode, type GenerationGuardErrorCode } from '@nino/shared';

// @nino/shared exporta o VALOR das tags, não o tipo; derivamos aqui pra poder chavear o mapa de
// dicas por ele (uma tag nova no shared passa a quebrar o typecheck em vez de cair calada na dica
// padrão).
type RatingTag = (typeof RATING_TAGS)[number];

// #342: o likeness é a promessa inteira do hook. Quando ele quebra, o app pedia o rating "é o
// mesmo pet?", guardava a resposta pro dataset e seguia pro signup: perguntava e não devolvia
// nada. Este módulo é a peça que devolve — a SEGUNDA TENTATIVA GUIADA.
//
// A lei (spec-06 §9.4): o Nino ASSUME o erro e pede uma foto melhor com uma dica ESPECÍFICA.
// Nunca um botão pelado de "tentar de novo": na maioria das vezes o pipeline não errou sozinho
// (foto escura, de longe, com mais de um bicho), e tentativa sem orientação é rolar o dado com o
// dinheiro do Paulo.
//
// Duas portas entram aqui, e a fala muda em cada uma:
//
// 1. O job FALHOU com um código `guard_*` (contrato §4): a foto é a causa e o backend sabe qual.
//    Quatro códigos, quatro falas distintas. A escolha entre "a foto é a causa" e "a culpa é
//    nossa" é do helper compartilhado `isGenerationGuardErrorCode()` — a tela nunca lista códigos.
// 2. O job deu `done`, mas o tutor disse que NÃO é o pet dele. Aqui não há código nenhum: a dica
//    sai das `RATING_TAGS` que ele acabou de marcar, que já dizem o que saiu errado no desenho.

export const GUIDED_RETRY_REASONS = [
  // Porta 1 — códigos `guard_*` do job (contrato §4).
  'no-pet',
  'human-subject',
  'multiple-pets',
  'not-identifiable',
  // Porta 2 — likeness reprovado pelo tutor, dica derivada das RATING_TAGS.
  'likeness-snout',
  'likeness-light',
  'likeness-body',
  'likeness-face',
  'likeness-default',
] as const;
export type GuidedRetryReason = (typeof GUIDED_RETRY_REASONS)[number];

// A fala do Nino pra cada causa. Cada uma nomeia UMA ação concreta que o tutor consegue executar
// com o celular na mão. Nenhuma delas é "tenta de novo" — essa é a frase proibida da issue.
const GUIDED_RETRY_BODY_KEYS: Record<GuidedRetryReason, string> = {
  'no-pet': 'generation.error.guard.noPet',
  'human-subject': 'generation.error.guard.humanSubject',
  'multiple-pets': 'generation.error.guard.multiplePets',
  'not-identifiable': 'generation.error.guard.notIdentifiable',
  'likeness-snout': 'reveal.guidedRetry.hint.snout',
  'likeness-light': 'reveal.guidedRetry.hint.light',
  'likeness-body': 'reveal.guidedRetry.hint.body',
  'likeness-face': 'reveal.guidedRetry.hint.face',
  'likeness-default': 'reveal.guidedRetry.hint.default',
};

export function guidedRetryBodyKey(reason: GuidedRetryReason): string {
  return GUIDED_RETRY_BODY_KEYS[reason];
}

// O mapa é `Record` sobre o union compartilhado: um quinto código de guard em @nino/shared quebra
// o build aqui em vez de virar uma tela muda. O acesso ainda é defensivo porque Metro consome o
// `dist` do shared por resolução clássica — dist mais novo que este arquivo é cenário real, e
// nesse caso a tela cai na fala genérica em vez de renderizar `undefined`.
const GUARD_REASON_BY_CODE: Record<GenerationGuardErrorCode, GuidedRetryReason> = {
  guard_no_pet: 'no-pet',
  guard_human_subject: 'human-subject',
  guard_multiple_pets: 'multiple-pets',
  guard_pet_not_identifiable: 'not-identifiable',
};

/**
 * Porta 1: `null` quando a causa NÃO é a foto (`qc_*`/`generation_failed`) — aí pedir outra foto
 * não ajuda e o discurso é o de "a culpa é nossa", que quem chama já sabe renderizar.
 */
export function guardRetryReason(code: string | null | undefined): GuidedRetryReason | null {
  if (!isGenerationGuardErrorCode(code)) return null;
  return GUARD_REASON_BY_CODE[code] ?? null;
}

// Porta 2: as tags que o tutor marcou dizem o que saiu errado NO DESENHO; a dica traduz isso pra
// o que ele pode mudar NA FOTO.
const HINT_BY_TAG: Record<RatingTag, GuidedRetryReason> = {
  'focinho-diferente': 'likeness-snout',
  'cor-errada': 'likeness-light',
  'raca-errada': 'likeness-body',
  uncanny: 'likeness-face',
  feio: 'likeness-face',
};

// A ORDEM é de prioridade e mora aqui, não no Record (chave de objeto não é contrato de ordem):
// quem marca "focinho diferente" e "feio" junto ganha a dica do focinho, a mais específica das duas.
const HINT_TAG_PRIORITY: readonly RatingTag[] = [
  'focinho-diferente',
  'cor-errada',
  'raca-errada',
  'uncanny',
  'feio',
];

/**
 * Porta 2: dica pra um likeness reprovado. Sem tag marcada, a fala padrão ainda nomeia três
 * ações concretas (de frente, com luz, focinho visível) — o piso é "acionável", nunca "genérico".
 */
export function likenessRetryReason(tags: readonly string[]): GuidedRetryReason {
  for (const tag of HINT_TAG_PRIORITY) {
    if (tags.includes(tag)) return HINT_BY_TAG[tag];
  }
  return 'likeness-default';
}

/** Só as falas que a TELA DE ERRO renderiza — entram nas cercas do degradado (#344). */
export function guardRetryCopyKeys(): string[] {
  return Object.values(GUARD_REASON_BY_CODE).map(guidedRetryBodyKey);
}

/** Todas as chaves de copy da segunda tentativa — usada pelas cercas de i18n. */
export function guidedRetryCopyKeys(): string[] {
  return [
    ...GUIDED_RETRY_REASONS.map(guidedRetryBodyKey),
    'reveal.guidedRetry.ownership',
    'reveal.guidedRetry.accept',
    'reveal.guidedRetry.decline',
    'reveal.guidedRetry.declined',
  ];
}

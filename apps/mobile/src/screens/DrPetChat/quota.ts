import type { ChatMessage } from '@nino/shared';

// Canon: `docs/product/monetization.md` §3 (emenda 2026-07-22) — grátis **3/dia**, pro **30/dia**.
// Os mesmos defaults que o backend aplica (`DRPET_DAILY_MESSAGE_LIMIT_FREE`/`_PRO`,
// `apps/api/src/config/env.ts`). Duplicados aqui de propósito, e é uma duplicação COM data de
// validade: o backend não devolve cota no contrato do chat (`packages/shared/src/contracts/chat.ts`
// não tem campo de saldo), então a única forma de a tela AVISAR ANTES é contar do lado dela. Quem
// decide de verdade continua sendo o servidor — `exhaustedByServer` abaixo é a palavra final.
export const DRPET_DAILY_LIMIT_FREE = 3;
export const DRPET_DAILY_LIMIT_PRO = 30;

// Aviso ANTECIPADO, nunca contador permanente (spec-07 §6): acende quando resta UMA conversa no
// grátis (a 2ª de 3 já enviada) e a ~25/30 no pro (§6b). Contador visível o tempo todo vira
// ansiedade, que é o oposto do que o espaço de confiança promete.
const WARN_AT_REMAINING_FREE = 1;
const WARN_AT_REMAINING_PRO = 5;

export type DrPetQuotaState = 'ok' | 'warning' | 'exhausted';

export interface DrPetQuota {
  limit: number;
  used: number;
  remaining: number;
  state: DrPetQuotaState;
}

export interface ResolveDrPetQuotaInput {
  messages: readonly ChatMessage[];
  isPro: boolean;
  now: Date;
  /** 429 `drpet_daily_message_quota_exhausted`: o servidor conta o dia inteiro do tutor, a tela só conta esta conversa. */
  exhaustedByServer?: boolean;
}

/** Mesmo dia no calendário LOCAL: a cota reseta à meia-noite do tutor, não em UTC (spec-07 §6b). */
export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function countMessagesSentToday(messages: readonly ChatMessage[], now: Date): number {
  return messages.filter(
    (message) => message.role === 'user' && isSameLocalDay(new Date(message.createdAt), now),
  ).length;
}

/**
 * Saldo do dia (spec-07 §6 e §6b). A resposta EM VOO nunca entra nesta conta: o que se conta são
 * as mensagens do TUTOR já enviadas, então a última resposta do dia continua chegando depois de a
 * cota fechar — "corte nunca no meio" é uma consequência de onde a contagem olha, não um caso
 * especial escrito em outro lugar.
 */
export function resolveDrPetQuota({
  messages,
  isPro,
  now,
  exhaustedByServer = false,
}: ResolveDrPetQuotaInput): DrPetQuota {
  const limit = isPro ? DRPET_DAILY_LIMIT_PRO : DRPET_DAILY_LIMIT_FREE;
  const used = countMessagesSentToday(messages, now);
  const remaining = Math.max(0, limit - used);
  const warnAt = isPro ? WARN_AT_REMAINING_PRO : WARN_AT_REMAINING_FREE;

  const state: DrPetQuotaState =
    exhaustedByServer || remaining === 0 ? 'exhausted' : remaining <= warnAt ? 'warning' : 'ok';

  return { limit, used, remaining, state };
}

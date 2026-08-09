import type { ChatMessage } from '@nino/shared';

export const DRPET_DAILY_LIMIT_FREE = 3;
export const DRPET_DAILY_LIMIT_PRO = 30;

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
  exhaustedByServer?: boolean;
}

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

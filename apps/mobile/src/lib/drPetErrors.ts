import { ApiRequestError } from './api';

// Os 4 códigos estruturados que o backend do chat (#11/#169/#198) pode lançar — todos 429
// exceto o kill switch (503), então o `code` é o único jeito de diferenciá-los (#203).
export const DRPET_ERROR_CODES = [
  'drpet_rate_limit_exceeded',
  'drpet_daily_message_quota_exhausted',
  'drpet_daily_global_quota_exhausted',
  'drpet_kill_switch_enabled',
] as const;
export type DrPetErrorCode = (typeof DRPET_ERROR_CODES)[number];

export interface DrPetErrorDetail {
  code: DrPetErrorCode;
  limit?: number;
  retryAfterMs?: number;
  resetAt?: string;
}

function isDrPetErrorCode(value: unknown): value is DrPetErrorCode {
  return typeof value === 'string' && (DRPET_ERROR_CODES as readonly string[]).includes(value);
}

/** Extrai o erro estruturado do Dr. Pet de um erro de `apiRequest`, ou `null` se não for um deles. */
export function parseDrPetError(error: unknown): DrPetErrorDetail | null {
  if (!(error instanceof ApiRequestError)) return null;
  const body = error.body as { code?: unknown; limit?: number; retryAfterMs?: number; resetAt?: string } | undefined;
  if (!body || !isDrPetErrorCode(body.code)) return null;
  return { code: body.code, limit: body.limit, retryAfterMs: body.retryAfterMs, resetAt: body.resetAt };
}

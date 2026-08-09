import { ApiRequestError } from './api';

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

export function parseDrPetError(error: unknown): DrPetErrorDetail | null {
  if (!(error instanceof ApiRequestError)) return null;
  const body = error.body as { code?: unknown; limit?: number; retryAfterMs?: number; resetAt?: string } | undefined;
  if (!body || !isDrPetErrorCode(body.code)) return null;
  return { code: body.code, limit: body.limit, retryAfterMs: body.retryAfterMs, resetAt: body.resetAt };
}

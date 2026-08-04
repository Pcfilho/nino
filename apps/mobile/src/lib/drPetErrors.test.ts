import { ApiRequestError } from './api';
import { parseDrPetError } from './drPetErrors';

describe('parseDrPetError (#203)', () => {
  it('extrai drpet_rate_limit_exceeded com limit e retryAfterMs', () => {
    const error = new ApiRequestError(429, {
      statusCode: 429,
      code: 'drpet_rate_limit_exceeded',
      limit: 5,
      retryAfterMs: 12_000,
    });

    expect(parseDrPetError(error)).toEqual({
      code: 'drpet_rate_limit_exceeded',
      limit: 5,
      retryAfterMs: 12_000,
      resetAt: undefined,
    });
  });

  it('extrai drpet_daily_message_quota_exhausted com limit e resetAt', () => {
    const error = new ApiRequestError(429, {
      code: 'drpet_daily_message_quota_exhausted',
      limit: 10,
      resetAt: '2026-07-21T00:00:00.000Z',
    });

    expect(parseDrPetError(error)).toEqual({
      code: 'drpet_daily_message_quota_exhausted',
      limit: 10,
      retryAfterMs: undefined,
      resetAt: '2026-07-21T00:00:00.000Z',
    });
  });

  it('extrai drpet_daily_global_quota_exhausted', () => {
    const error = new ApiRequestError(429, {
      code: 'drpet_daily_global_quota_exhausted',
      limit: 100,
      resetAt: '2026-07-21T00:00:00.000Z',
    });

    expect(parseDrPetError(error)?.code).toBe('drpet_daily_global_quota_exhausted');
  });

  it('extrai drpet_kill_switch_enabled (503, sem limit/resetAt)', () => {
    const error = new ApiRequestError(503, { code: 'drpet_kill_switch_enabled' });

    expect(parseDrPetError(error)).toEqual({
      code: 'drpet_kill_switch_enabled',
      limit: undefined,
      retryAfterMs: undefined,
      resetAt: undefined,
    });
  });

  it('retorna null para um ApiRequestError sem code reconhecido', () => {
    const error = new ApiRequestError(500, { message: 'internal error' });

    expect(parseDrPetError(error)).toBeNull();
  });

  it('retorna null para um ApiRequestError sem body', () => {
    expect(parseDrPetError(new ApiRequestError(404))).toBeNull();
  });

  it('retorna null para erros que não são ApiRequestError', () => {
    expect(parseDrPetError(new TypeError('network error'))).toBeNull();
    expect(parseDrPetError(new Error('generic'))).toBeNull();
    expect(parseDrPetError('not an error')).toBeNull();
  });
});

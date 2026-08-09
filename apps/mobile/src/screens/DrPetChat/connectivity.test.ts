import { ApiRequestError } from '@/lib/api';

import { isNetworkFailure } from './connectivity';

describe('isNetworkFailure (spec-07 §7)', () => {
  it('trata a rejeição do fetch do React Native como falta de conexão', () => {
    expect(isNetworkFailure(new TypeError('Network request failed'))).toBe(true);
  });

  it('não confunde resposta do servidor com falta de conexão', () => {
    expect(isNetworkFailure(new ApiRequestError(503, { code: 'drpet_kill_switch_enabled' }))).toBe(false);
    expect(isNetworkFailure(new ApiRequestError(429, { code: 'drpet_rate_limit_exceeded' }))).toBe(false);
  });

  it('erro comum da aplicação não vira offline', () => {
    expect(isNetworkFailure(new Error('authenticated user required'))).toBe(false);
    expect(isNetworkFailure(null)).toBe(false);
    expect(isNetworkFailure(undefined)).toBe(false);
  });
});

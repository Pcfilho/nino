import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

jest.mock('firebase-admin/app', () => ({ applicationDefault: jest.fn(), getApps: jest.fn(() => []), initializeApp: jest.fn(() => ({})) }));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn(() => ({ verifyToken: jest.fn().mockRejectedValue(new Error('invalid')) })) }));

import { AppCheckGuard } from './app-check.guard';

const DEV_TOKEN = 'dev-token-that-is-at-least-32-characters';

function context(token?: string): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers: token ? { 'x-firebase-appcheck': token } : {} }) }),
  } as unknown as ExecutionContext;
}

function guard(values: Record<string, unknown>) {
  return new AppCheckGuard(new ConfigService(values));
}

describe('AppCheckGuard', () => {
  it('rejeita request sem token quando o gate está ativo', async () => {
    await expect(guard({ APP_CHECK_ENABLED: true }).canActivate(context())).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('aceita bypass explícito somente fora de produção', async () => {
    await expect(guard({ APP_CHECK_ENABLED: true, NODE_ENV: 'development', APP_CHECK_DEV_BYPASS_TOKEN: DEV_TOKEN })
      .canActivate(context(DEV_TOKEN))).resolves.toBe(true);
  });

  it('não aceita bypass em produção', async () => {
    await expect(guard({ APP_CHECK_ENABLED: true, NODE_ENV: 'production', APP_CHECK_DEV_BYPASS_TOKEN: DEV_TOKEN })
      .canActivate(context(DEV_TOKEN))).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

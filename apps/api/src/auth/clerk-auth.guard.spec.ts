import { verifyToken } from '@clerk/backend';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';

import { ClerkAuthGuard, type AuthenticatedRequest } from './clerk-auth.guard';
import type { UsersRepository } from '../modules/pets/users.repository';

jest.mock('@clerk/backend', () => ({ verifyToken: jest.fn() }));

function context(request: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

function makeGuard(config: Record<string, string | undefined>, isPublic = false) {
  const users = { ensureForClerk: jest.fn().mockResolvedValue('local-user-id') };
  const guard = new ClerkAuthGuard(
    { get: (key: string) => config[key] } as ConfigService,
    users as unknown as UsersRepository,
    { getAllAndOverride: () => isPublic } as unknown as Reflector
  );
  return { guard, users };
}

describe('ClerkAuthGuard global', () => {
  beforeEach(() => jest.clearAllMocks());

  it('permite rota @Public sem Bearer', async () => {
    const { guard } = makeGuard({}, true);
    await expect(guard.canActivate(context({ headers: {} }))).resolves.toBe(true);
  });

  it('responde 401 em rota protegida sem Bearer', async () => {
    const { guard } = makeGuard({});
    await expect(guard.canActivate(context({ headers: {} }))).rejects.toThrow(
      UnauthorizedException
    );
  });

  it('verifica JWT via PEM e expõe o id local', async () => {
    jest.mocked(verifyToken).mockResolvedValue({ sub: 'user_clerk' } as never);
    const request = { headers: { authorization: 'Bearer session-token' } };
    const { guard, users } = makeGuard({ CLERK_JWT_KEY: 'public-pem' });

    await expect(guard.canActivate(context(request))).resolves.toBe(true);

    expect(verifyToken).toHaveBeenCalledWith('session-token', {
      jwtKey: 'public-pem',
      authorizedParties: undefined,
    });
    expect(users.ensureForClerk).toHaveBeenCalledWith('user_clerk');
    expect(request).toHaveProperty('ninoUserId', 'local-user-id');
  });

  it('aceita bypass apenas quando token e usuário explícitos coincidem', async () => {
    const token = 'local-token-with-at-least-32-characters';
    const request = { headers: { authorization: `Bearer ${token}` } };
    const { guard, users } = makeGuard({
      CLERK_AUTH_DEV_BYPASS_TOKEN: token,
      CLERK_AUTH_DEV_USER_ID: 'user_local_dev',
    });

    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(verifyToken).not.toHaveBeenCalled();
    expect(users.ensureForClerk).toHaveBeenCalledWith('user_local_dev');
  });
});

describe('ClerkAuthGuard aviso de cerca inerte (#128)', () => {
  function guard(values: Record<string, string | undefined>) {
    const config = { get: (key: string) => values[key] } as never;
    const users = { ensureForClerk: jest.fn() } as never;
    const reflector = { getAllAndOverride: () => false } as never;
    return new ClerkAuthGuard(config, users, reflector);
  }

  /**
   * `authorizedParties` é defesa em profundidade contra token emitido para outra origem da MESMA
   * instância Clerk. Sem a env, o parâmetro vai `undefined` e a Clerk não checa o `azp` — a cerca
   * existe no código e não existe em produção. MEDI que a env não está no Cloud Run.
   */
  it('avisa no boot quando a verificação está ligada mas o azp não é validado', () => {
    const instance = guard({ CLERK_SECRET_KEY: 'sk_test', CLERK_AUTHORIZED_PARTIES: undefined });
    const warn = jest.spyOn(instance['logger'], 'warn').mockImplementation(() => undefined);

    instance.onModuleInit();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('CLERK_AUTHORIZED_PARTIES'));
  });

  it('não avisa quando a env está configurada', () => {
    const instance = guard({ CLERK_SECRET_KEY: 'sk_test', CLERK_AUTHORIZED_PARTIES: 'https://app.nino' });
    const warn = jest.spyOn(instance['logger'], 'warn').mockImplementation(() => undefined);

    instance.onModuleInit();

    expect(warn).not.toHaveBeenCalled();
  });

  it('não avisa quando o Clerk nem está configurado (dev sem auth)', () => {
    const instance = guard({});
    const warn = jest.spyOn(instance['logger'], 'warn').mockImplementation(() => undefined);

    instance.onModuleInit();

    expect(warn).not.toHaveBeenCalled();
  });
});

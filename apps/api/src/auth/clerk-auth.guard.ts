import { verifyToken } from '@clerk/backend';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { IS_PUBLIC_KEY } from './public.decorator';
import { UsersRepository } from '../modules/pets/users.repository';

export interface AuthenticatedRequest extends Request {
  ninoUserId?: string;
}

@Injectable()
export class ClerkAuthGuard implements CanActivate, OnModuleInit {
  private readonly logger = new Logger(ClerkAuthGuard.name);

  /**
   * `authorizedParties` é defesa em profundidade contra token emitido para OUTRA origem da mesma
   * instância Clerk. Quando `CLERK_AUTHORIZED_PARTIES` não está configurada, o parâmetro vai como
   * `undefined` e a Clerk simplesmente não checa o `azp` — a cerca existe no código e não existe
   * em produção.
   *
   * Foi o que MEDI em 2026-07-25: a env não está no Cloud Run. Um aviso no boot é o mínimo para
   * que isso pare de ser invisível; falhar o boot quebraria produção por uma proteção que hoje já
   * está ausente, o que seria trocar um risco por uma queda.
   */
  onModuleInit(): void {
    const configured = this.config.get<string>('CLERK_AUTHORIZED_PARTIES');
    const verifies = this.config.get<string>('CLERK_JWT_KEY') ?? this.config.get<string>('CLERK_SECRET_KEY');
    if (verifies && !configured) {
      this.logger.warn(
        'CLERK_AUTHORIZED_PARTIES ausente: o `azp` do token NÃO é validado. A verificação de assinatura continua valendo, mas a defesa contra token de outra origem da mesma instância está inativa.',
      );
    }
  }

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersRepository,
    private readonly reflector: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!token && isPublic) return true;

    const jwtKey = this.config.get<string>('CLERK_JWT_KEY');
    const secretKey = this.config.get<string>('CLERK_SECRET_KEY');
    const bypassToken = this.config.get<string>('CLERK_AUTH_DEV_BYPASS_TOKEN');
    const bypassUserId = this.config.get<string>('CLERK_AUTH_DEV_USER_ID');
    if (!token) throw new UnauthorizedException('valid Clerk session required');

    try {
      if (bypassToken && bypassUserId && token === bypassToken) {
        request.ninoUserId = await this.users.ensureForClerk(bypassUserId);
        return true;
      }
      if (!jwtKey && !secretKey) throw new Error('Clerk verification is not configured');
      const claims = await verifyToken(token, {
        ...(jwtKey ? { jwtKey } : { secretKey }),
        authorizedParties: this.config
          .get<string>('CLERK_AUTHORIZED_PARTIES')
          ?.split(',')
          .map((party) => party.trim())
          .filter(Boolean),
      });
      request.ninoUserId = await this.users.ensureForClerk(claims.sub);
      return true;
    } catch {
      throw new UnauthorizedException('valid Clerk session required');
    }
  }
}

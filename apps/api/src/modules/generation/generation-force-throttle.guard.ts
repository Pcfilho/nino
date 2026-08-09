import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GENERATION_FORCED_THROTTLE_BODIES, GENERATION_FORCE_THROTTLE_KINDS } from '@nino/shared';
import type { Request, Response } from 'express';

export const GENERATION_FORCE_THROTTLE_HEADER = 'x-nino-force-throttle';

function readForcedKind(request: Request): (typeof GENERATION_FORCE_THROTTLE_KINDS)[number] | null {
  const raw = request.headers[GENERATION_FORCE_THROTTLE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' &&
    (GENERATION_FORCE_THROTTLE_KINDS as readonly string[]).includes(value)
    ? (value as (typeof GENERATION_FORCE_THROTTLE_KINDS)[number])
    : null;
}

@Injectable()
export class GenerationForceThrottleGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    if (!this.config.get<boolean>('GENERATION_TEST_HOOKS_ENABLED', false)) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const forced = readForcedKind(request);
    if (!forced) return true;

    if (forced === 'burst') {
      const response = context.switchToHttp().getResponse<Response>();
      response.header('Retry-After-generation', '60');
    }

    throw new HttpException(GENERATION_FORCED_THROTTLE_BODIES[forced], 429);
  }
}

import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { timingSafeEqual } from 'node:crypto';

function constantTimeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class AppCheckGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config.get<boolean>('APP_CHECK_ENABLED', true)) return true;

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      appCheckInstanceId?: string;
    }>();
    const raw = request.headers['x-firebase-appcheck'];
    const token = Array.isArray(raw) ? raw[0] : raw;
    if (!token) throw new UnauthorizedException('valid App Check token required');

    const bypass = this.config.get<string>('APP_CHECK_DEV_BYPASS_TOKEN');
    const nodeEnv = this.config.get<string>('NODE_ENV');
    if (nodeEnv !== 'production' && bypass && constantTimeEqual(token, bypass)) return true;

    try {
      const projectId = this.config.get<string>('FIREBASE_PROJECT_ID');
      const app = getApps()[0] ?? initializeApp({ credential: applicationDefault(), projectId });
      const verified = await getAppCheck(app).verifyToken(token);
      // A identidade VERIFICADA da instalação do app. É o que permite chavear cota por algo que o
      // cliente não escolhe: `anonSessionId` vem do corpo e trocá-lo a cada request derruba
      // throttle e cap por sessão de uma vez (#126).
      request.appCheckInstanceId = verified.token.sub;
      return true;
    } catch {
      throw new UnauthorizedException('invalid App Check token');
    }
  }
}

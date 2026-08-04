import { BadRequestException, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Chave do throttle, do mais confiável para o menos (#126).
 *
 * `anonSessionId` vem do CORPO da requisição: quem o rotaciona a cada chamada derruba de uma vez o
 * throttle por minuto e o cap por sessão. O dinheiro seguia protegido pelo cap global, mas um único
 * ator com token App Check válido conseguia queimar o orçamento do dia e negar serviço a todo mundo.
 *
 * A identidade da instalação verificada pelo App Check não é escolhida pelo cliente, então ela vem
 * antes. `anonSessionId` continua servindo de correlação do funil e de último recurso quando o App
 * Check está desligado (dev).
 */
@Injectable()
export class GenerationThrottleGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const userId = req.ninoUserId;
    if (typeof userId === 'string' && userId.length > 0) return `user:${userId}`;
    const appInstance = req.appCheckInstanceId;
    if (typeof appInstance === 'string' && appInstance.length > 0) return `app:${appInstance}`;
    const body = req.body as { anonSessionId?: unknown } | undefined;
    if (typeof body?.anonSessionId !== 'string' || body.anonSessionId.length === 0) {
      throw new BadRequestException('anonSessionId is required');
    }
    return `anon:${body.anonSessionId}`;
  }
}

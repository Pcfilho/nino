import { CanActivate, ExecutionContext, HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GENERATION_FORCED_THROTTLE_BODIES, GENERATION_FORCE_THROTTLE_KINDS } from '@nino/shared';
import type { Request, Response } from 'express';

/** Header que o atalho de teste aceita. Deliberadamente FORA de `@nino/shared`: não é parte do
 * contrato que o mobile real fala com a API, é uma porta de serviço pra QA/e2e falarem direto
 * com o backend (curl, Maestro, etc.) — o app nunca deveria conhecer nem enviar isto. */
export const GENERATION_FORCE_THROTTLE_HEADER = 'x-nino-force-throttle';

function readForcedKind(request: Request): (typeof GENERATION_FORCE_THROTTLE_KINDS)[number] | null {
  const raw = request.headers[GENERATION_FORCE_THROTTLE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' &&
    (GENERATION_FORCE_THROTTLE_KINDS as readonly string[]).includes(value)
    ? (value as (typeof GENERATION_FORCE_THROTTLE_KINDS)[number])
    : null;
}

/**
 * #510: hoje a ÚNICA forma de ver o estado degradado de cota é esgotar cota de verdade — sorte,
 * não cerca (o comentário histórico em `maestro/flows/cota-degradada.yaml` documenta o quanto
 * isso é frágil: qual dos dois 429 aparece na 4ª tentativa depende de TIMING). Este guard deixa
 * forçar CADA UM dos formatos de 429 do funil — burst, cota de sessão, cota de aquisição, cota de
 * regeneração —, byte a byte iguais ao que o caminho real produz (`GENERATION_FORCED_THROTTLE_BODIES`
 * em `@nino/shared`, a MESMA fonte que os testes dos dois lados usam), sem enfileirar job nem
 * gastar uma geração paga.
 *
 * A TRAVA é `GENERATION_TEST_HOOKS_ENABLED` (`config/env.ts`): default `false`, e o boot RECUSA
 * subir se ela vier `true` com `NODE_ENV=production` — mesmo padrão do bypass de dev do Clerk e
 * do App Check já usados neste arquivo. Enquanto ela está desligada, o header é IGNORADO por
 * completo: nenhum branch abaixo lê `request.headers` antes de checar a env, e a função devolve
 * `true` (deixa passar) na primeira linha. Isso importa porque a ORDEM da checagem é a própria
 * trava — se algum dia alguém inverter (ler o header primeiro, decidir "ligado ou não" depois só
 * pra escolher a mensagem), um cliente qualquer ganha de graça um gatilho de negação de serviço
 * contra o funil de geração, e não uma env que o operador esqueceu de configurar: viraria uma
 * porta que SEMPRE existe, só que normalmente fechada por sorte de configuração.
 */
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
      // Mesmo nome de header que o `@nestjs/throttler` real emite pro throttler nomeado
      // "generation" (`Retry-After${suffix}`, ver `throttler.guard.js` do pacote) — valor
      // arbitrário porque aqui não existe storage de rate-limit real pra calcular o restante.
      response.header('Retry-After-generation', '60');
    }

    throw new HttpException(GENERATION_FORCED_THROTTLE_BODIES[forced], 429);
  }
}

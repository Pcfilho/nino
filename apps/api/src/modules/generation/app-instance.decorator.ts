import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

/**
 * Identidade VERIFICADA da instalação do app, posta na request pelo `AppCheckGuard` (#126).
 *
 * `undefined` quando o App Check está desligado (dev) ou quando o bypass local foi usado — nesses
 * casos a cota cai de volta no `anonSessionId`, que é o que existe.
 */
export const AppInstanceId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined => {
    const request = context.switchToHttp().getRequest<{ appCheckInstanceId?: string }>();
    return request.appCheckInstanceId;
  },
);

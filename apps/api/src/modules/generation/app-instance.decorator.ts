import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

export const AppInstanceId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined => {
    const request = context.switchToHttp().getRequest<{ appCheckInstanceId?: string }>();
    return request.appCheckInstanceId;
  },
);

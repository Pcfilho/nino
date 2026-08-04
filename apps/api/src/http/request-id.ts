import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { genId } from '@nino/shared';

export interface RequestWithId {
  id?: unknown;
}

interface ResponseWithHeaders {
  setHeader(name: string, value: string): unknown;
}

export function createPinoRequestId(
  _request: unknown,
  response: ResponseWithHeaders,
): string {
  const requestId = genId();
  response.setHeader('x-request-id', requestId);
  return requestId;
}

export function requestIdFrom(request: RequestWithId): string {
  if (
    (typeof request.id === 'string' || typeof request.id === 'number') &&
    String(request.id).length > 0
  ) {
    return String(request.id);
  }
  const requestId = genId();
  request.id = requestId;
  return requestId;
}

export const CurrentRequestId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    requestIdFrom(context.switchToHttp().getRequest<RequestWithId>()),
);

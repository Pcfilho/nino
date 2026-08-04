import {
  Catch,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';

import { requestIdFrom, type RequestWithId } from '../../http/request-id';

interface GenerationRequest extends RequestWithId {
  log?: { error: (bindings: Record<string, unknown>, message: string) => void };
}

function normalizeException(exception: unknown): {
  status: number;
  rawBody: string | Record<string, unknown>;
} {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    if (status >= 500) {
      return { status, rawBody: { statusCode: status, message: 'Internal server error' } };
    }
    const rawBody = exception.getResponse();
    return {
      status,
      rawBody:
        typeof rawBody === 'string'
          ? rawBody
          : rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
            ? (rawBody as Record<string, unknown>)
          : { message: 'Internal server error' },
    };
  }
  if (exception instanceof ZodError) {
    return {
      status: HttpStatus.BAD_REQUEST,
      rawBody: {
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Validation failed',
        errors: exception.issues,
      },
    };
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    rawBody: {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
    },
  };
}

@Catch()
export class GenerationExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<GenerationRequest>();
    const response = http.getResponse<Response>();
    const requestId = requestIdFrom(request);
    const { status, rawBody } = normalizeException(exception);

    if (status >= 500) {
      request.log?.error({ err: exception, requestId }, 'generation request failed');
    }

    const body =
      typeof rawBody === 'string'
        ? { statusCode: status, message: rawBody }
        : !Array.isArray(rawBody)
          ? rawBody
          : { statusCode: status, message: 'Internal server error' };

    response.status(status).json({ ...body, requestId });
  }
}

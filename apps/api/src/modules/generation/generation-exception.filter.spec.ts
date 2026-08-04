import {
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  UnauthorizedException,
  type ArgumentsHost,
} from '@nestjs/common';

import { GenerationExceptionFilter } from './generation-exception.filter';

function httpHost(requestId = 'req-generation-123') {
  const response = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const request = { id: requestId, url: '/generation' };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('GenerationExceptionFilter', () => {
  it.each([
    ['400', new BadRequestException('invalid photo'), 400],
    ['401', new UnauthorizedException('invalid app check'), 401],
    ['429', new HttpException('daily quota exhausted', HttpStatus.TOO_MANY_REQUESTS), 429],
  ])('adiciona o mesmo requestId do pino ao erro HTTP %s', (_label, exception, status) => {
    const { host, response } = httpHost();

    new GenerationExceptionFilter().catch(exception, host);

    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'req-generation-123' }),
    );
  });

  it('não vaza detalhe do erro 5xx e ainda devolve requestId', () => {
    const { host, response } = httpHost();

    new GenerationExceptionFilter().catch(new Error('provider secret'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
      requestId: 'req-generation-123',
    });
  });

  it('preserva o código estruturado do 429 para o mobile', () => {
    const { host, response } = httpHost();

    new GenerationExceptionFilter().catch(new HttpException({
      statusCode: 429,
      error: 'Too Many Requests',
      code: 'generation_regeneration_quota_exhausted',
      bucket: 'regeneration',
      limit: 10,
    }, HttpStatus.TOO_MANY_REQUESTS), host);

    expect(response.json).toHaveBeenCalledWith({
      statusCode: 429,
      error: 'Too Many Requests',
      code: 'generation_regeneration_quota_exhausted',
      bucket: 'regeneration',
      limit: 10,
      requestId: 'req-generation-123',
    });
  });

  it('higieniza também um HttpException 5xx com detalhe do provider', () => {
    const { host, response } = httpHost();

    new GenerationExceptionFilter().catch(
      new InternalServerErrorException('gemini key sk-live-SECRET'),
      host,
    );

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
      requestId: 'req-generation-123',
    });
    expect(JSON.stringify(response.json.mock.calls)).not.toContain('sk-live-SECRET');
  });
});

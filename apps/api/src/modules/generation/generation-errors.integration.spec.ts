import 'reflect-metadata';

import {
  BadRequestException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  UnauthorizedException,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';

jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));

import { AppCheckGuard } from './app-check.guard';
import { GenerationController } from './generation.controller';
import { GenerationExceptionFilter } from './generation-exception.filter';
import { GenerationForceThrottleGuard } from './generation-force-throttle.guard';
import { GenerationService } from './generation.service';
import { GenerationThrottleGuard } from './generation-throttle.guard';
import { RatingService } from './rating.service';

describe('Generation HTTP errors + requestId', () => {
  let app: INestApplication;
  const service = { enqueue: jest.fn(), get: jest.fn(), getView: jest.fn() };
  const ratingService = { submit: jest.fn(), submitSet: jest.fn() };
  const appCheck = { canActivate: jest.fn(() => true) };
  const throttle = { canActivate: jest.fn(() => true) };
  // #510: este arquivo cobre o pipeline de erro genérico (401/404/500), não o atalho de teste —
  // esse tem cerca própria em `generation-force-throttle.guard.spec.ts`. Aqui ele fica sempre
  // desarmado (`canActivate` sempre `true`) pra não interferir nas asserções deste arquivo.
  const forceThrottle = { canActivate: jest.fn(() => true) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GenerationController],
      providers: [
        GenerationExceptionFilter,
        { provide: GenerationService, useValue: service },
        { provide: RatingService, useValue: ratingService },
      ],
    })
      .overrideGuard(AppCheckGuard)
      .useValue(appCheck)
      .overrideGuard(GenerationThrottleGuard)
      .useValue(throttle)
      .overrideGuard(GenerationForceThrottleGuard)
      .useValue(forceThrottle)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });

  afterAll(async () => app?.close());

  beforeEach(() => {
    jest.clearAllMocks();
    appCheck.canActivate.mockReturnValue(true);
    throttle.canActivate.mockReturnValue(true);
    forceThrottle.canActivate.mockReturnValue(true);
  });

  it('cobre validação 400 no enqueue', async () => {
    service.enqueue.mockRejectedValueOnce(new BadRequestException('invalid photo'));

    const response = await request(app.getHttpServer())
      .post('/generation')
      .send({
        photo: 'data:image/jpeg;base64,AAAA',
        anonSessionId: 'session-1',
        consent: {
          acceptedAt: '2026-07-19T12:00:00.000Z',
          policyVersion: 'draft-2026-07-19',
        },
      });

    expect(response.status).toBe(400);
    expect(response.body).toEqual(expect.objectContaining({ requestId: expect.any(String) }));
  });

  it('cobre 401 do App Check guard', async () => {
    appCheck.canActivate.mockImplementationOnce(() => {
      throw new UnauthorizedException('invalid app check');
    });

    const response = await request(app.getHttpServer()).post('/generation').send({});

    expect(response.status).toBe(401);
    expect(response.body).toEqual(expect.objectContaining({ requestId: expect.any(String) }));
  });

  it('cobre 429 do throttle guard', async () => {
    throttle.canActivate.mockImplementationOnce(() => {
      throw new HttpException('rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
    });

    const response = await request(app.getHttpServer()).post('/generation').send({});

    expect(response.status).toBe(429);
    expect(response.body).toEqual(expect.objectContaining({ requestId: expect.any(String) }));
  });

  it('cobre 404 e 5xx no polling sem vazar o erro interno', async () => {
    service.getView
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new InternalServerErrorException('provider secret'));

    const notFound = await request(app.getHttpServer()).get('/generation/missing');
    const internal = await request(app.getHttpServer()).get('/generation/exploded');

    expect(notFound.status).toBe(404);
    expect(notFound.body).toEqual(expect.objectContaining({ requestId: expect.any(String) }));
    expect(internal.status).toBe(500);
    expect(internal.body).toEqual({
      statusCode: 500,
      message: 'Internal server error',
      requestId: expect.any(String),
    });
    expect(JSON.stringify(internal.body)).not.toContain('provider secret');
  });

  it('devolve no job falho o requestId estável gravado pelo worker', async () => {
    service.getView.mockResolvedValueOnce({
      id: '019c83a8-f54d-7000-8000-000000000002',
      status: 'failed',
      result: null,
      error: 'generation_failed',
      failureRequestId: '019c83a8-f54d-7000-8000-000000000003',
    });

    const response = await request(app.getHttpServer()).get(
      '/generation/019c83a8-f54d-7000-8000-000000000002',
    );

    expect(response.body.requestId).toBe('019c83a8-f54d-7000-8000-000000000003');
  });
});

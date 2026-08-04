import 'reflect-metadata';

import { HttpStatus, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';

import { GENERATION_FORCED_THROTTLE_BODIES, GENERATION_FORCE_THROTTLE_KINDS } from '@nino/shared';

jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));

import { AppCheckGuard } from './app-check.guard';
import { GenerationController } from './generation.controller';
import { GenerationExceptionFilter } from './generation-exception.filter';
import { GENERATION_FORCE_THROTTLE_HEADER, GenerationForceThrottleGuard } from './generation-force-throttle.guard';
import { GenerationService } from './generation.service';
import { GenerationThrottleGuard } from './generation-throttle.guard';
import { RatingService } from './rating.service';

const validBody = {
  photo: 'data:image/jpeg;base64,AAAA',
  anonSessionId: 'session-1',
  consent: { acceptedAt: '2026-07-19T12:00:00.000Z', policyVersion: 'draft-2026-07-19' },
};

describe('GenerationForceThrottleGuard (#510)', () => {
  let app: INestApplication;
  const service = { enqueue: jest.fn() };
  const ratingService = {};
  const appCheck = { canActivate: jest.fn(() => true) };
  const throttle = { canActivate: jest.fn(() => true) };
  // `get` real (não mockado com valor fixo): cada teste liga/desliga a env chamando
  // `hooksEnabled = <bool>` — é a mesma dimensão temporal que `docs/agents/cercas-de-teste.md`
  // pede pra não apagar (a #371 mordeu justo nisso, com um objeto resolvido de uma vez só).
  let hooksEnabled = false;
  const config = {
    get: jest.fn((key: string, fallback?: unknown) =>
      key === 'GENERATION_TEST_HOOKS_ENABLED' ? hooksEnabled : fallback,
    ),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GenerationController],
      providers: [
        GenerationExceptionFilter,
        GenerationForceThrottleGuard,
        { provide: ConfigService, useValue: config },
        { provide: GenerationService, useValue: service },
        { provide: RatingService, useValue: ratingService },
      ],
    })
      .overrideGuard(AppCheckGuard)
      .useValue(appCheck)
      .overrideGuard(GenerationThrottleGuard)
      .useValue(throttle)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });

  afterAll(async () => app?.close());

  beforeEach(() => {
    hooksEnabled = false;
    jest.clearAllMocks();
    service.enqueue.mockResolvedValue({ id: 'job-1', status: 'queued' });
  });

  describe('GENERATION_TEST_HOOKS_ENABLED=false (produção e default local)', () => {
    it.each(GENERATION_FORCE_THROTTLE_KINDS)(
      'ignora o header por completo mesmo pedindo "%s" — enqueue segue o caminho real',
      async (kind) => {
        const response = await request(app.getHttpServer())
          .post('/generation')
          .set(GENERATION_FORCE_THROTTLE_HEADER, kind)
          .send(validBody);

        expect(response.status).toBe(202);
        expect(service.enqueue).toHaveBeenCalledTimes(1);
        expect(response.headers['retry-after-generation']).toBeUndefined();
      },
    );

    it('comportamento com o header é IDÊNTICO ao comportamento sem ele (a prova de "ignorado")', async () => {
      const withoutHeader = await request(app.getHttpServer()).post('/generation').send(validBody);
      const withHeader = await request(app.getHttpServer())
        .post('/generation')
        .set(GENERATION_FORCE_THROTTLE_HEADER, 'session')
        .send(validBody);

      expect(withHeader.status).toBe(withoutHeader.status);
      expect(withHeader.body).toEqual(withoutHeader.body);
    });
  });

  describe('GENERATION_TEST_HOOKS_ENABLED=true', () => {
    beforeEach(() => {
      hooksEnabled = true;
    });

    it.each(GENERATION_FORCE_THROTTLE_KINDS)(
      'força o 429 "%s" byte a byte igual ao contrato — sem chamar service.enqueue',
      async (kind) => {
        const response = await request(app.getHttpServer())
          .post('/generation')
          .set(GENERATION_FORCE_THROTTLE_HEADER, kind)
          .send(validBody);

        expect(response.status).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(response.body).toEqual({
          ...GENERATION_FORCED_THROTTLE_BODIES[kind],
          requestId: expect.any(String),
        });
        expect(service.enqueue).not.toHaveBeenCalled();
      },
    );

    it('só o burst carrega o header Retry-After-generation — cota não tem, esperar não resolve', async () => {
      const burst = await request(app.getHttpServer())
        .post('/generation')
        .set(GENERATION_FORCE_THROTTLE_HEADER, 'burst')
        .send(validBody);
      const session = await request(app.getHttpServer())
        .post('/generation')
        .set(GENERATION_FORCE_THROTTLE_HEADER, 'session')
        .send(validBody);

      expect(burst.headers['retry-after-generation']).toBe('60');
      expect(session.headers['retry-after-generation']).toBeUndefined();
    });

    it('valor de header desconhecido não força nada — segue pro caminho real', async () => {
      const response = await request(app.getHttpServer())
        .post('/generation')
        .set(GENERATION_FORCE_THROTTLE_HEADER, 'nao-existe')
        .send(validBody);

      expect(response.status).toBe(202);
      expect(service.enqueue).toHaveBeenCalledTimes(1);
    });

    it('sem o header, mesmo ligado, segue pro caminho real', async () => {
      const response = await request(app.getHttpServer()).post('/generation').send(validBody);

      expect(response.status).toBe(202);
      expect(service.enqueue).toHaveBeenCalledTimes(1);
    });
  });
});

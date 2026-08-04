import { NotFoundException } from '@nestjs/common';

// generation.controller.ts importa AppCheckGuard (#124) só como decorator de @enqueue —
// carrega firebase-admin/app-check (→ jose, ESM) mesmo sem exercitar o guard aqui.
jest.mock('firebase-admin/app', () => ({ applicationDefault: jest.fn(), getApps: jest.fn(() => []), initializeApp: jest.fn(() => ({})) }));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn(() => ({ verifyToken: jest.fn() })) }));

import { GenerationController } from './generation.controller';
import type { GenerationService } from './generation.service';
import type { RatingService } from './rating.service';

function makeController() {
  const service = { get: jest.fn(), getView: jest.fn() };
  const ratingService = { submit: jest.fn(), submitSet: jest.fn() };
  const controller = new GenerationController(
    service as unknown as GenerationService,
    ratingService as unknown as RatingService,
  );
  return { controller, service, ratingService };
}

const ratingDto = { expression: 'heroi', verdict: 'legal', tags: [], anonSessionId: 'session-1' } as const;

describe('GenerationController', () => {
  describe('poll', () => {
    it('expõe identidade curada quando a vision confirmou o pet', async () => {
      const { controller, service } = makeController();
      service.getView.mockResolvedValueOnce({
        id: 'job-done', status: 'done', error: null,
        result: {
          portraitUrl: 'https://x',
          schema: {
            petDetected: true, confidence: 0.91, species: 'dog',
            breedGuess: 'vira-lata caramelo', baseColor: 'caramelo', coatLength: 'short',
            earType: 'floppy', faceShape: 'round', pattern: 'solid', markings: [],
            eyeColor: 'brown', distinguishingFeatures: [], traits: [],
          },
        },
      });

      await expect(controller.poll('job-done')).resolves.toMatchObject({
        identity: {
          species: 'dog', breedGuess: 'vira-lata caramelo', baseColor: 'caramelo',
          coatLength: 'short', earType: 'floppy', faceShape: 'round', confidence: 0.91,
        },
      });
    });

    it.each([
      ['sem schema', { id: 'job-done', status: 'done', result: { portraitUrl: 'https://x' }, error: null }],
      ['vision rejeitada', { id: 'job-rejected', status: 'done', result: { portraitUrl: 'https://x', schema: { petDetected: false, confidence: 0 } }, error: null }],
      ['sem espécie', { id: 'job-done-no-species', status: 'done', result: { portraitUrl: 'https://x', schema: { petDetected: true, confidence: 0.9, species: null } }, error: null }],
    ])('não expõe identidade em job %s', async (_case, job) => {
      const { controller, service } = makeController();
      service.getView.mockResolvedValueOnce(job);

      await expect(controller.poll(job.id)).resolves.toMatchObject({ identity: null });
    });

    it('expõe o estágio persistido enquanto o pipeline processa', async () => {
      const { controller, service } = makeController();
      service.getView.mockResolvedValueOnce({
        id: 'job-processing',
        status: 'processing',
        stage: 'cutting',
        result: null,
        error: null,
      });

      await expect(controller.poll('job-processing')).resolves.toMatchObject({
        status: 'processing',
        stage: 'cutting',
      });
    });

    it('expõe o requestId do poll somente quando o job falhou', async () => {
      const { controller, service } = makeController();
      service.getView
        .mockResolvedValueOnce({
          id: 'job-failed',
          status: 'failed',
          result: null,
          error: 'generation_failed',
          failureRequestId: 'req-worker-failed',
        })
        .mockResolvedValueOnce({ id: 'job-done', status: 'done', result: { portraitUrl: 'https://x' }, error: null });

      await expect(controller.poll('job-failed')).resolves.toMatchObject({
        status: 'failed',
        requestId: 'req-worker-failed',
      });
      await expect(controller.poll('job-done')).resolves.not.toHaveProperty('requestId');
    });
  });

  describe('rate', () => {
    it('lança NotFoundException e não chama ratingService.submit quando o job não existe', async () => {
      const { controller, service, ratingService } = makeController();
      service.get.mockResolvedValue(null);

      await expect(controller.rate('missing-id', ratingDto)).rejects.toThrow(NotFoundException);
      expect(ratingService.submit).not.toHaveBeenCalled();
    });

    it('chama ratingService.submit quando o job existe', async () => {
      const { controller, service, ratingService } = makeController();
      service.get.mockResolvedValue({ id: 'job-1', status: 'done', anonSessionId: 'session-1' });
      ratingService.submit.mockResolvedValue({ id: 'rating-1', jobId: 'job-1', ...ratingDto });

      await controller.rate('job-1', ratingDto);

      expect(ratingService.submit).toHaveBeenCalledWith('job-1', ratingDto, undefined);
    });

    it('aceita requestedBy correspondente e nega outro usuário', async () => {
      const { controller, service, ratingService } = makeController();
      service.get.mockResolvedValue({
        id: 'job-auth',
        status: 'done',
        requestedBy: 'user-1',
        anonSessionId: null,
      });
      ratingService.submit.mockResolvedValue({
        id: 'rating-1',
        jobId: 'job-auth',
        expression: 'heroi',
        verdict: 'legal',
        tags: [],
      });
      const authenticatedDto = { expression: 'heroi', verdict: 'legal', tags: [] } as const;

      await controller.rate('job-auth', authenticatedDto, 'user-1');
      await expect(controller.rate('job-auth', authenticatedDto, 'user-2')).rejects.toThrow(
        NotFoundException,
      );

      expect(ratingService.submit).toHaveBeenCalledWith(
        'job-auth',
        authenticatedDto,
        'user-1',
      );
    });
  });

  describe('setRate', () => {
    it('aceita apenas job set pertencente à sessão', async () => {
      const { controller, service, ratingService } = makeController();
      service.get.mockResolvedValue({ id: 'job-1', status: 'done', mode: 'set', anonSessionId: 'session-1' });
      ratingService.submitSet.mockResolvedValue({ id: 'rating-1', jobId: 'job-1', samePet: true });

      await controller.setRate('job-1', { anonSessionId: 'session-1', samePet: true });

      expect(ratingService.submitSet).toHaveBeenCalledWith('job-1', {
        anonSessionId: 'session-1',
        samePet: true,
      }, undefined);
    });

    it('retorna 404 para job single ou sessão diferente', async () => {
      const { controller, service, ratingService } = makeController();
      service.get.mockResolvedValue({ id: 'job-1', status: 'done', mode: 'single', anonSessionId: 'session-1' });

      await expect(controller.setRate('job-1', {
        anonSessionId: 'session-2',
        samePet: false,
      })).rejects.toThrow(NotFoundException);
      expect(ratingService.submitSet).not.toHaveBeenCalled();
    });
  });
});

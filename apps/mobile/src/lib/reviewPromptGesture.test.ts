
const mockIsAvailableAsync = jest.fn(async (..._args: unknown[]) => true);
const mockRequestReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-store-review', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  requestReview: (...args: unknown[]) => mockRequestReview(...args),
}));

const mockHasPromptedForReview = jest.fn(async (..._args: unknown[]) => false);
const mockMarkPromptedForReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: (...args: unknown[]) => mockHasPromptedForReview(...args),
  markPromptedForReview: (...args: unknown[]) => mockMarkPromptedForReview(...args),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import {
  SATISFACTION_GESTURES,
  requestReviewForGesture,
  resetReviewPromptSessionForTests,
  type SatisfactionGesture,
} from './reviewPromptGesture';
import { useReviewPromptGateStore } from '@/stores/useReviewPromptGateStore';

const JOB = 'job-1';

describe('requestReviewForGesture (#343)', () => {
  beforeEach(() => {
    mockIsAvailableAsync.mockClear();
    mockRequestReview.mockClear();
    mockHasPromptedForReview.mockClear();
    mockMarkPromptedForReview.mockClear();
    mockTrack.mockClear();
    mockIsAvailableAsync.mockResolvedValue(true);
    mockRequestReview.mockResolvedValue(undefined);
    mockHasPromptedForReview.mockResolvedValue(false);
    mockMarkPromptedForReview.mockResolvedValue(undefined);
    resetReviewPromptSessionForTests();
    useReviewPromptGateStore.getState().resetReviewPromptGate();
  });

  it('conhece exatamente três gestos de satisfação (§9.4)', () => {
    expect(SATISFACTION_GESTURES).toEqual(['rating_positive', 'shared', 'saved']);
  });

  describe.each(SATISFACTION_GESTURES)('gesto %s', (gesture: SatisfactionGesture) => {
    it('pede a avaliação uma vez e marca a flag da instalação', async () => {
      await requestReviewForGesture(gesture, JOB);

      expect(mockRequestReview).toHaveBeenCalledTimes(1);
      expect(mockMarkPromptedForReview).toHaveBeenCalledTimes(1);
    });

    it('leva o gesto que disparou no evento (é tudo que conseguimos medir)', async () => {
      await requestReviewForGesture(gesture, JOB);

      expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
        gesture,
        generation_job_id: JOB,
      });
    });

    it('NÃO pede depois de um rating negativo do mesmo cartoon (a trava da #342)', async () => {
      useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', JOB);

      await requestReviewForGesture(gesture, JOB);

      expect(mockRequestReview).not.toHaveBeenCalled();
      expect(mockIsAvailableAsync).not.toHaveBeenCalled();
      expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
      expect(mockTrack).not.toHaveBeenCalledWith('store_review_prompted', expect.anything());
    });
  });

  it('reprovar o cartoon A não emudece o gesto feito sobre o cartoon B', async () => {
    useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-anterior');

    await requestReviewForGesture('shared', JOB);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
  });

  it('nunca pede mais de uma vez por sessão, mesmo com dois gestos diferentes', async () => {
    await requestReviewForGesture('rating_positive', JOB);
    await requestReviewForGesture('shared', JOB);
    await requestReviewForGesture('saved', JOB);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
      gesture: 'rating_positive',
      generation_job_id: JOB,
    });
  });

  it('nunca pede duas vezes com gestos concorrentes no mesmo tick', async () => {
    await Promise.all([
      requestReviewForGesture('shared', JOB),
      requestReviewForGesture('saved', JOB),
    ]);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
  });

  it('respeita o orçamento anual: nada de pedir se já pedimos nesta instalação', async () => {
    mockHasPromptedForReview.mockResolvedValue(true);

    await requestReviewForGesture('saved', JOB);

    expect(mockHasPromptedForReview).toHaveBeenCalled();
    expect(mockRequestReview).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalledWith('store_review_prompted', expect.anything());
  });

  it('não pede quando o aparelho não sabe exibir o prompt', async () => {
    mockIsAvailableAsync.mockResolvedValue(false);

    await requestReviewForGesture('shared', JOB);

    expect(mockIsAvailableAsync).toHaveBeenCalled();
    expect(mockRequestReview).not.toHaveBeenCalled();
    expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
  });

  it('engole a falha do módulo nativo: avaliação nunca quebra o gesto de quem chamou', async () => {
    mockRequestReview.mockRejectedValue(new Error('sem StoreKit'));

    await expect(requestReviewForGesture('shared', JOB)).resolves.toBeUndefined();
    expect(mockTrack).not.toHaveBeenCalledWith('store_review_prompted', expect.anything());
  });

  it('não queima a ficha da instalação quando o módulo nativo rejeita', async () => {
    mockRequestReview.mockRejectedValue(new Error('RMUnsuccessfulTaskException'));

    await requestReviewForGesture('shared', JOB);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
    expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
  });

  it('depois de uma rejeição nativa, uma sessão futura ainda pode pedir', async () => {
    mockRequestReview.mockRejectedValue(new Error('RMTaskException'));
    await requestReviewForGesture('shared', JOB);

    resetReviewPromptSessionForTests();
    mockRequestReview.mockResolvedValue(undefined);
    await requestReviewForGesture('saved', JOB);

    expect(mockRequestReview).toHaveBeenCalledTimes(2);
    expect(mockMarkPromptedForReview).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
      gesture: 'saved',
      generation_job_id: JOB,
    });
  });

  it('aceita gesto sem job identificado sem confundir com bloqueio', async () => {
    await requestReviewForGesture('shared', null);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
      gesture: 'shared',
      generation_job_id: null,
    });
  });
});

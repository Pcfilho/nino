// ============================================================================================
// #343 · spec-06 §9.4 / §11.4 — ESTA É A CERCA do "pedido de avaliação só após gesto de
// satisfação".
//
// O que ela protege: 3 fichas por 365 dias, CEGAS (a loja não diz se o prompt apareceu nem o que
// o usuário fez). Gastar uma delas em quem não deu nenhum sinal — ou pior, em quem acabou de
// dizer que o cartoon não parece com o pet dele — é queimar munição irrecuperável no pior momento.
//
// As asserções são sobre o MÓDULO NATIVO (`expo-store-review`) e sobre a flag persistida, não
// sobre um estado interno nosso: é o pedido de verdade que precisa não acontecer.
// ============================================================================================

const mockIsAvailableAsync = jest.fn(async (..._args: unknown[]) => true);
const mockRequestReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-store-review', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  requestReview: (...args: unknown[]) => mockRequestReview(...args),
}));

// A persistência real ("uma vez por instalação") já é coberta por reviewPrompt.test.ts; aqui só
// precisamos controlar a resposta da flag por teste.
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
// A trava da #342 entra AQUI de verdade (sem mock): é o mesmo estado que o reveal escreve.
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

  // A trava é DO cartoon reprovado, não da sessão (ver o cabeçalho de useReviewPromptGateStore):
  // a 2ª tentativa que dá certo é o melhor momento do funil e não pode ser comida em silêncio.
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

  // Dois gestos que terminam no mesmo tick (salvar e compartilhar em sequência rápida) não podem
  // atravessar a porta juntos: a ficha da sessão é reservada ANTES do primeiro await.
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

  // A ficha da INSTALAÇÃO não expira e é cega: se ela for queimada antes do pedido, uma rejeição do
  // módulo nativo emudece o app para sempre e a telemetria jura que nunca pedimos. E `requestReview`
  // rejeita de verdade: no Android, `RMUnsuccessfulTaskException` quando `requestReviewFlow` falha
  // (install fora da Play, sem rede) e `RMTaskException` quando `launchReviewFlow` falha — nenhuma
  // das duas é prevista por `isAvailableAsync`, que só confere que o pacote da Play Store existe.
  // No iOS, `MissingCurrentWindowSceneException` quando nenhuma cena em foreground resolve. Por
  // isso a flag só pode ser marcada DEPOIS.
  it('não queima a ficha da instalação quando o módulo nativo rejeita', async () => {
    mockRequestReview.mockRejectedValue(new Error('RMUnsuccessfulTaskException'));

    await requestReviewForGesture('shared', JOB);

    expect(mockRequestReview).toHaveBeenCalledTimes(1);
    expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
  });

  // O corolário do teste acima: falhou o módulo nativo, a instalação continua com direito a pedir.
  // A trava que sobra é só a da sessão, e ela morre com o processo.
  it('depois de uma rejeição nativa, uma sessão futura ainda pode pedir', async () => {
    mockRequestReview.mockRejectedValue(new Error('RMTaskException'));
    await requestReviewForGesture('shared', JOB);

    // Sessão nova: só a trava em memória se solta, a flag persistida continua como estava.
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

import { act, renderHook, waitFor } from '@testing-library/react-native';

// ============================================================================================
// Motor de compartilhar/salvar extraído do sheet `/share-format` (#508) — antes vivia dentro de
// `ShareFormatScreen` e era testado lá; agora é executado pela ORIGEM (`SingleReveal`,
// `AnonHomeScreen`) e testado aqui, isolado das duas telas que o chamam. A cobertura de que a
// ESCOLHA volta e é executada com o formato certo mora em `shareCorridorAnonimo.test.tsx`
// (reveal) e `AnonHome/index.test.tsx` (casa anônima) — este arquivo cobre os detalhes do
// próprio motor: erro, permissão negada, sucesso, e o pedido de avaliação (#343).
// ============================================================================================

const mockImpactAsync = jest.fn(async (..._args: unknown[]) => undefined);
const mockNotificationAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-haptics', () => ({
  impactAsync: (...args: unknown[]) => mockImpactAsync(...args),
  notificationAsync: (...args: unknown[]) => mockNotificationAsync(...args),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockIsAvailableAsync = jest.fn(async (..._args: unknown[]) => true);
const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockRequestPermissionsAsync = jest.fn(async (..._args: unknown[]) => ({ granted: true }));
const mockSaveToLibraryAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...args),
  saveToLibraryAsync: (...args: unknown[]) => mockSaveToLibraryAsync(...args),
}));

const mockCaptureRef = jest.fn(async (..._args: unknown[]) => 'file:///mock-cache/share-card.png');
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({ trackWithSession: (...args: unknown[]) => mockTrack(...args) }));

const mockStoreReviewAvailable = jest.fn(async (..._args: unknown[]) => true);
const mockRequestReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-store-review', () => ({
  isAvailableAsync: (...args: unknown[]) => mockStoreReviewAvailable(...args),
  requestReview: (...args: unknown[]) => mockRequestReview(...args),
}));

const mockHasPromptedForReview = jest.fn(async (..._args: unknown[]) => false);
const mockMarkPromptedForReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: (...args: unknown[]) => mockHasPromptedForReview(...args),
  markPromptedForReview: (...args: unknown[]) => mockMarkPromptedForReview(...args),
}));

import '@/i18n';
import { resetReviewPromptSessionForTests } from '@/lib/reviewPromptGesture';
import { useReviewPromptGateStore } from '@/stores/useReviewPromptGateStore';
import { useShareCorridorExecutor } from './useShareCorridorExecutor';

const storiesRef = { current: { props: { testID: 'share-card', style: { width: 270 } } } } as never;
const feedRef = { current: { props: { testID: 'share-card', style: { width: 360 } } } } as never;

async function setup() {
  return await renderHook(() => useShareCorridorExecutor({ stories: storiesRef, feed: feedRef }));
}

describe('useShareCorridorExecutor (#508)', () => {
  beforeEach(() => {
    mockImpactAsync.mockClear();
    mockNotificationAsync.mockClear();
    mockIsAvailableAsync.mockClear();
    mockShareAsync.mockClear();
    mockRequestPermissionsAsync.mockClear();
    mockSaveToLibraryAsync.mockClear();
    mockCaptureRef.mockClear();
    mockTrack.mockClear();
    mockIsAvailableAsync.mockResolvedValue(true);
    mockShareAsync.mockResolvedValue(undefined);
    mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
    mockSaveToLibraryAsync.mockResolvedValue(undefined);
    mockStoreReviewAvailable.mockClear();
    mockRequestReview.mockClear();
    mockHasPromptedForReview.mockClear();
    mockMarkPromptedForReview.mockClear();
    mockStoreReviewAvailable.mockResolvedValue(true);
    mockRequestReview.mockResolvedValue(undefined);
    mockHasPromptedForReview.mockResolvedValue(false);
    mockMarkPromptedForReview.mockResolvedValue(undefined);
    resetReviewPromptSessionForTests();
    useReviewPromptGateStore.getState().resetReviewPromptGate();
  });

  it('compartilha o card capturado no formato pedido, com haptic de sucesso', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'share', 'job-1');
    });

    expect(mockCaptureRef).toHaveBeenCalledWith(storiesRef, { format: 'png', result: 'tmpfile' });
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///mock-cache/share-card.png',
      expect.objectContaining({ dialogTitle: expect.any(String) }),
    );
    expect(mockNotificationAsync).toHaveBeenCalledWith('success');
    expect(mockTrack).toHaveBeenCalledWith('share_format', { format: 'stories', generation_job_id: 'job-1' });
    expect(mockTrack).toHaveBeenCalledWith('portrait_shared', { format: 'stories', generation_job_id: 'job-1' });
    expect(result.current.error).toBeNull();
  });

  it('compartilhamento indisponível vira erro, sem captureRef nem shareAsync', async () => {
    mockIsAvailableAsync.mockResolvedValueOnce(false);
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'share', 'job-1');
    });

    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
    expect(result.current.error).toBeTruthy();
  });

  it('salva o card capturado no formato pedido e marca sucesso', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('feed', 'save', 'job-1');
    });

    expect(mockCaptureRef).toHaveBeenCalledWith(feedRef, { format: 'png', result: 'tmpfile' });
    expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///mock-cache/share-card.png');
    expect(result.current.saved).toBe(true);
    expect(result.current.error).toBeNull();
  });

  it('permissão de galeria negada vira erro com o formato marcado para "compartilhar agora"', async () => {
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'save', 'job-1');
    });

    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(result.current.error).toBeTruthy();
    expect(result.current.deniedFormat).toBe('stories');
    expect(mockTrack).toHaveBeenCalledWith('portrait_save_denied', {
      format: 'stories',
      generation_job_id: 'job-1',
    });
  });

  it('falha do captureRef vira erro, sem marcar saved', async () => {
    mockCaptureRef.mockRejectedValueOnce(new Error('capture failed'));
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'share', 'job-1');
    });

    expect(result.current.error).toBeTruthy();
    expect(result.current.saved).toBe(false);
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('tentativa nova limpa erro/saved/deniedFormat da tentativa anterior', async () => {
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'save', 'job-1');
    });
    expect(result.current.error).toBeTruthy();
    expect(result.current.deniedFormat).toBe('stories');

    await act(async () => {
      await result.current.runFormat('feed', 'save', 'job-1');
    });
    expect(result.current.error).toBeNull();
    expect(result.current.deniedFormat).toBeNull();
    expect(result.current.saved).toBe(true);
  });

  // #343 — compartilhar/salvar são gestos de satisfação que podem pedir avaliação na loja.
  it('compartilhar com sucesso pede avaliação com o gesto "shared"', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'share', 'job-1');
    });

    await waitFor(() => expect(mockRequestReview).toHaveBeenCalledTimes(1));
    expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
      gesture: 'shared',
      generation_job_id: 'job-1',
    });
  });

  it('salvar com sucesso pede avaliação com o gesto "saved"', async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'save', 'job-1');
    });

    await waitFor(() => expect(mockRequestReview).toHaveBeenCalledTimes(1));
    expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
      gesture: 'saved',
      generation_job_id: 'job-1',
    });
  });

  it('permissão negada NÃO pede avaliação', async () => {
    mockRequestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'save', 'job-1');
    });

    expect(mockRequestReview).not.toHaveBeenCalled();
  });

  it('likeness reprovado (trava #342) não pede avaliação nem ao compartilhar com sucesso', async () => {
    useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-1');
    const { result } = await setup();

    await act(async () => {
      await result.current.runFormat('stories', 'share', 'job-1');
    });

    await waitFor(() =>
      expect(mockTrack).toHaveBeenCalledWith('portrait_shared', {
        format: 'stories',
        generation_job_id: 'job-1',
      }),
    );
    expect(mockRequestReview).not.toHaveBeenCalled();
  });
});

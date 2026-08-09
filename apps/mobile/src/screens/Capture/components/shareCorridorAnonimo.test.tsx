import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';


jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));
jest.mock('@sentry/react-native', () => ({
  captureMessage: jest.fn(),
  captureException: jest.fn(),
  init: jest.fn(),
}));

const routerPushes: { pathname: string; params: Record<string, string | undefined> }[] = [];
const searchParams: Record<string, string | undefined> = {};
const mockRouterBack = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (arg: { pathname: string; params: Record<string, string | undefined> }) => {
      routerPushes.push(arg);
      Object.assign(searchParams, arg.params);
    },
    back: (...args: unknown[]) => mockRouterBack(...args),
  },
  useLocalSearchParams: () => searchParams,
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
  Stack: { Screen: () => null },
}));

jest.mock('@/lib/analytics', () => ({ trackWithSession: jest.fn() }));
jest.mock('@/hooks/useRating', () => ({
  useRating: () => ({ submit: jest.fn(async () => undefined), submitted: false, error: null }),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockSaveToLibraryAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: (...args: unknown[]) => mockSaveToLibraryAsync(...args),
}));

const capturedRefWidths: (number | undefined)[] = [];
const mockCaptureRef = jest.fn(async (ref: unknown) => {
  const node = (ref as { current?: { props?: { style?: { width?: number } } } })?.current;
  capturedRefWidths.push(node?.props?.style?.width);
  return 'file:///mock-cache/share-card.png';
});
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) => {
      const onLoad = props.onLoad as (() => void) | undefined;
      React.useEffect(() => {
        onLoad?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 1x ao montar, como o onLoad real.
      }, []);
      return <View testID={props.testID as string} />;
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  ...(jest.requireActual('react-native-safe-area-context') as object),
  useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 34, left: 0 }),
}));

import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import '@/i18n';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';
import { ShareFormatScreen } from './ShareFormatScreen';
import { SingleReveal } from './SingleReveal';

const PORTRAIT = 'http://x/heroi.png';

function RevealHarness({ onRetake }: { onRetake: () => void }) {
  const shareChoice = useSheetReturnStore((s) => s.shareChoice);
  const consumeShareChoice = useSheetReturnStore((s) => s.consumeShareChoiceAction);
  const [pendingShareChoice, setPendingShareChoice] = useState<ShareChoice | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      setPendingShareChoice(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );
  return (
    <SingleReveal
      jobId="job-1"
      portraitUrl={PORTRAIT}
      onRetake={onRetake}
      pendingShareChoice={pendingShareChoice}
      onShareChoiceHandled={() => setPendingShareChoice(null)}
    />
  );
}

async function renderRevealAnonimo() {
  return await render(<RevealHarness onRetake={() => {}} />);
}

async function renderSheetAnonimo() {
  return await render(<ShareFormatScreen />);
}

describe('#340/#508 — corredor de saída do cartoon funciona ANÔNIMO (cerca, spec-06 §9.4/§11.5)', () => {
  beforeEach(() => {
    routerPushes.length = 0;
    Object.keys(searchParams).forEach((k) => delete searchParams[k]);
    mockShareAsync.mockClear();
    mockSaveToLibraryAsync.mockClear();
    mockCaptureRef.mockClear();
    capturedRefWidths.length = 0;
    mockRouterBack.mockClear();
    useSheetReturnStore.setState({ shareChoice: null });
  });

  it('o reveal mostra os DOIS CTAs de saída sem sessão nem entitlement', async () => {
    const { getByTestId, findByTestId } = await renderRevealAnonimo();

    expect(await findByTestId('reveal-share')).toBeTruthy();
    expect(getByTestId('reveal-save')).toBeTruthy();
  });

  it('CERCA (a): o sheet só devolve a escolha (format+intent) e fecha — não captura nem compartilha', async () => {
    searchParams.intent = 'share';
    const sheet = await renderSheetAnonimo();

    await act(async () => {
      fireEvent.press(sheet.getByTestId('share-format-stories'));
    });

    expect(useSheetReturnStore.getState().shareChoice).toEqual({ format: 'stories', intent: 'share' });
    expect(mockRouterBack).toHaveBeenCalled();
    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('CERCA (c): SingleReveal sozinho NÃO reage a shareChoice — quem entrega é a prop, não o store', async () => {
    const { getByTestId } = await render(
      <SingleReveal
        jobId="job-1"
        portraitUrl={PORTRAIT}
        onRetake={() => {}}
        pendingShareChoice={null}
        onShareChoiceHandled={() => {}}
      />,
    );
    await waitFor(() => expect(getByTestId('reveal-share')).toBeTruthy());

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
    });

    expect(mockCaptureRef).not.toHaveBeenCalled();
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('CERCA (b): COMPARTILHAR vai do reveal até o arquivo compartilhado no FORMATO escolhido, sem conta', async () => {
    const reveal = await renderRevealAnonimo();
    const shareCta = await reveal.findByTestId('reveal-share');
    await act(async () => {
      fireEvent.press(shareCta);
    });

    expect(routerPushes).toEqual([
      { pathname: '/share-format', params: expect.objectContaining({ intent: 'share' }) },
    ]);

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
    });

    await waitFor(() => expect(mockCaptureRef).toHaveBeenCalled());
    expect(capturedRefWidths).toEqual([360]);
    await waitFor(() =>
      expect(mockShareAsync).toHaveBeenCalledWith(
        'file:///mock-cache/share-card.png',
        expect.anything(),
      ),
    );
    expect(useSheetReturnStore.getState().shareChoice).toBeNull();
  });

  it('CERCA (b): SALVAR vai do reveal até o arquivo na galeria no FORMATO escolhido, sem conta', async () => {
    const reveal = await renderRevealAnonimo();
    const saveCta = await reveal.findByTestId('reveal-save');
    await act(async () => {
      fireEvent.press(saveCta);
    });

    expect(routerPushes).toEqual([
      { pathname: '/share-format', params: expect.objectContaining({ intent: 'save' }) },
    ]);

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'stories', intent: 'save' });
    });

    await waitFor(() =>
      expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///mock-cache/share-card.png'),
    );
    expect(capturedRefWidths).toEqual([270]);
    expect(reveal.getByTestId('reveal-save-success')).toBeTruthy();
  });

  it('o painel de ações vive fora do herói — nenhum controle sobre o cartoon (#385)', async () => {
    const { findByTestId, getByTestId } = await renderRevealAnonimo();
    await findByTestId('reveal-share');

    const hero = within(getByTestId('reveal-hero'));

    expect(hero.queryByTestId('reveal-image')).not.toBeNull();

    expect(getByTestId('reveal-actions-panel')).toBeTruthy();
    expect(hero.queryByTestId('reveal-actions-panel')).toBeNull();
    expect(hero.queryByTestId('reveal-share')).toBeNull();
    expect(hero.queryByTestId('reveal-save')).toBeNull();
  });

  it('a barra de ações usa tratamento secondary sobre o papel, sem scrim (#385, spec-01 §2c)', async () => {
    const { findByTestId, getByTestId } = await renderRevealAnonimo();
    await findByTestId('reveal-share');

    for (const testID of ['reveal-share', 'reveal-save']) {
      const className = getByTestId(testID).props.className as string;
      expect(className).toContain('bg-secondary');
      expect(className).toContain('border-ink-mute');
      expect(className).not.toContain('bg-night');
    }
  });
});

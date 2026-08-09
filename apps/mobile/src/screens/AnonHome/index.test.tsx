jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));


const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(async () => false),
  requestReview: jest.fn(async () => undefined),
}));
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: jest.fn(async () => true),
  markPromptedForReview: jest.fn(async () => undefined),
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

const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    back: jest.fn(),
  },
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('@/components/ui/NinoMascot', () => ({ NinoMascot: () => null }));

const mockGetLatestCartoon = jest.fn();
jest.mock('@/lib/localCartoon', () => ({
  getLatestCartoon: () => mockGetLatestCartoon(),
}));

const mockGetPendingGeneration = jest.fn();
jest.mock('@/lib/pendingGeneration', () => ({
  getPendingGeneration: () => mockGetPendingGeneration(),
}));

const mockIsDismissed = jest.fn();
const mockDismiss = jest.fn(async () => undefined);
jest.mock('@/lib/signupInvite', () => ({
  isSignupInviteDismissed: () => mockIsDismissed(),
  dismissSignupInvite: () => mockDismiss(),
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';

import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { AnonHomeScreen } from './index';

const CARTOON = {
  jobId: 'job-1',
  uri: 'file:///documents/cartoons/job-1.png',
  createdAt: '2026-07-24T10:00:00.000Z',
};

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

async function renderHome() {
  const screen = await render(<AnonHomeScreen />);
  await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());
  return screen;
}

describe('AnonHomeScreen — casa anônima (#347, spec-06 §9.6)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockPush.mockClear();
    mockReplace.mockClear();
    mockDismiss.mockClear();
    mockGetLatestCartoon.mockResolvedValue(CARTOON);
    mockGetPendingGeneration.mockResolvedValue(null);
    mockIsDismissed.mockResolvedValue(false);
    useSheetReturnStore.setState({ signUpCompleted: false, shareChoice: null });
    mockShareAsync.mockClear();
    mockSaveToLibraryAsync.mockClear();
    mockCaptureRef.mockClear();
    capturedRefWidths.length = 0;
  });

  it('mostra o cartoon salvo localmente e o Nino', async () => {
    const { getByTestId } = await renderHome();

    expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: CARTOON.uri }]);
    expect(getByTestId('anon-home-nino')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('anon_home_viewed', { has_cartoon: true });
  });

  it('compartilhar e salvar levam ao MESMO sheet de formato do reveal, sem conta', async () => {
    const { getByTestId } = await renderHome();

    await press(getByTestId('anon-home-share'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/share-format',
      params: { portraitUrl: CARTOON.uri, jobId: CARTOON.jobId, intent: 'share' },
    });

    await press(getByTestId('anon-home-save'));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: '/share-format',
      params: { portraitUrl: CARTOON.uri, jobId: CARTOON.jobId, intent: 'save' },
    });
  });

  it('CERCA (#508): a escolha que volta do sheet executa AQUI, no formato certo, sem conta', async () => {
    const { getByTestId } = await renderHome();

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
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('CERCA (#508): salvar pelo mesmo mecanismo grava o arquivo capturado na galeria, sem conta', async () => {
    await renderHome();

    await act(async () => {
      useSheetReturnStore.getState().completeShareChoice({ format: 'stories', intent: 'save' });
    });

    await waitFor(() =>
      expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///mock-cache/share-card.png'),
    );
    expect(capturedRefWidths).toEqual([270]);
  });

  it('o convite de conta é recusável, e recusar NÃO fecha a porta (o link aparece)', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    expect(getByTestId('anon-home-signup-invite')).toBeTruthy();
    expect(queryByTestId('anon-home-signup-link')).toBeNull();

    await press(getByTestId('anon-home-signup-decline'));

    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(mockDismiss).toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(getByTestId('anon-home-signup-link')).toBeTruthy();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  it('recusa persistida: quem já disse "agora não" não vê o cartão de novo', async () => {
    mockIsDismissed.mockResolvedValue(true);
    const { getByTestId, queryByTestId } = await renderHome();

    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(getByTestId('anon-home-signup-link')).toBeTruthy();
  });

  it('aceitar o convite abre o signup (rota formSheet), sem prender o cartoon', async () => {
    const { getByTestId } = await renderHome();

    await press(getByTestId('anon-home-signup-accept'));

    expect(mockPush).toHaveBeenCalledWith('/sign-up');
  });

  it('a tela avisa a rota e não navega sozinha depois do signup', async () => {
    const onSignupCompleted = jest.fn();
    const screen = await render(<AnonHomeScreen onSignupCompleted={onSignupCompleted} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    expect(onSignupCompleted).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByTestId('anon-home-screen')).toBeTruthy();
  });

  it('sem convite (tutor já tem conta): nem cartão, nem link, e a casa segue inteira', async () => {
    mockIsDismissed.mockResolvedValue(false);
    const screen = await render(<AnonHomeScreen showSignupInvite={false} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    expect(screen.queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(screen.queryByTestId('anon-home-signup-link')).toBeNull();
    expect(screen.getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(screen.getByTestId('anon-home-another')).toBeTruthy();
  });

  it('consome o sinal de signup que ela mesma disparou (senão envenena a /capture)', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    await press(getByTestId('anon-home-signup-accept'));
    expect(mockPush).toHaveBeenCalledWith('/sign-up');

    await act(async () => {
      useSheetReturnStore.getState().completeSignUp();
    });

    expect(useSheetReturnStore.getState().signUpCompleted).toBe(false);
    expect(queryByTestId('anon-home-signup-invite')).toBeNull();
    expect(queryByTestId('anon-home-signup-link')).toBeNull();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  it('com job em voo empilha a captura por cima da casa, preservando a volta', async () => {
    mockGetPendingGeneration.mockResolvedValue({ jobId: 'job-2', startedAt: '2026-07-25T09:00:00.000Z' });
    const { getByTestId } = await renderHome();

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/capture'));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('sem job em voo a casa não empilha nada', async () => {
    await renderHome();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('com job em voo MAS chegando como saída da captura, não devolve o tutor pra lá', async () => {
    mockGetPendingGeneration.mockResolvedValue({
      jobId: 'job-2',
      startedAt: '2026-07-25T09:00:00.000Z',
    });
    const screen = await render(<AnonHomeScreen resumePendingGeneration={false} />);
    await waitFor(() => expect(screen.getByTestId('anon-home-screen')).toBeTruthy());

    expect(mockPush).not.toHaveBeenCalledWith('/capture');
    expect(screen.getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('ao voltar da captura a casa relê o disco e mostra o cartoon NOVO', async () => {
    const { getByTestId, rerender } = await renderHome();
    expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: CARTOON.uri }]);

    const novo = {
      jobId: 'job-2',
      uri: 'file:///documents/cartoons/job-2.png',
      createdAt: '2026-07-25T11:00:00.000Z',
    };
    mockGetLatestCartoon.mockResolvedValue(novo);

    await act(async () => {
      rerender(<AnonHomeScreen key="refocus" />);
    });

    await waitFor(() =>
      expect(getByTestId('anon-home-cartoon').props.source).toEqual([{ uri: novo.uri }]),
    );
  });

  it('sem cartoon no disco a casa não vira beco: o "fazer outro" continua', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);
    const { getByTestId, queryByTestId } = await renderHome();

    expect(queryByTestId('anon-home-cartoon')).toBeNull();
    expect(getByTestId('anon-home-no-cartoon')).toBeTruthy();
    expect(getByTestId('anon-home-another')).toBeTruthy();
  });

  it('sem cartoon, o Nino não promete ter guardado o cartoon', async () => {
    mockGetLatestCartoon.mockResolvedValue(null);
    const { getByTestId, queryByText } = await renderHome();

    expect(queryByText(/Guardei o cartoon/)).toBeNull();
    expect(getByTestId('anon-home-nino')).toBeTruthy();
  });

  it('com cartoon, a saudação volta a ser a que promete o arquivo guardado', async () => {
    const { getByText } = await renderHome();

    expect(getByText(/Guardei o cartoon aqui pra você/)).toBeTruthy();
  });
});

describe('AnonHomeScreen — "Fazer outro" é rota, não sheet embutido (#347/#508)', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockPush.mockClear();
    mockReplace.mockClear();
    mockGetLatestCartoon.mockResolvedValue(CARTOON);
    mockGetPendingGeneration.mockResolvedValue(null);
    mockIsDismissed.mockResolvedValue(true);
    useSheetReturnStore.setState({ anotherCartoonAction: null });
  });

  it('"Fazer outro" empilha a rota `/another-cartoon`, sem sheet embutido', async () => {
    const { getByTestId, queryByTestId } = await renderHome();

    await press(getByTestId('anon-home-another'));

    expect(mockPush).toHaveBeenCalledWith('/another-cartoon');
    expect(queryByTestId('another-cartoon-subject')).toBeNull();
  });

  it('ao voltar da rota com uma escolha, empilha a captura e consome o sinal', async () => {
    const { getByTestId } = await renderHome();
    mockPush.mockClear();

    await act(async () => {
      useSheetReturnStore.getState().completeAnotherCartoon({ subject: 'same_pet', tags: [] });
    });

    expect(mockPush).toHaveBeenCalledWith('/capture');
    expect(useSheetReturnStore.getState().anotherCartoonAction).toBeNull();
    expect(getByTestId('anon-home-cartoon')).toBeTruthy();
  });

  it('sem escolha nenhuma (voltou pelo gesto nativo) não empilha a captura sozinha', async () => {
    await renderHome();
    expect(mockPush).not.toHaveBeenCalledWith('/capture');
  });
});

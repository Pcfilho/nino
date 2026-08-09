import type { ReactNode } from 'react';

import type { GenerationFailure } from '@/lib/generationErrors';


jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@sentry/react-native', () => ({
  captureMessage: jest.fn(),
  captureException: jest.fn(),
  init: jest.fn(),
}));

jest.mock('@/components/ui', () => {
  const actual = jest.requireActual('@/components/ui');
  const { View } = require('react-native');
  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible: boolean; children?: ReactNode }) =>
      visible ? <View testID="mock-bottom-sheet">{children}</View> : null,
  };
});

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    CameraView: React.forwardRef(function MockCameraView(
      props: Record<string, unknown>,
      _ref: unknown,
    ) {
      return <View testID={props.testID as string} />;
    }),
    useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  };
});

jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Image = (props: Record<string, unknown>) => {
    const onLoad = props.onLoad as (() => void) | undefined;
    React.useEffect(() => {
      onLoad?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- 1x ao montar, como o onLoad real.
    }, []);
    return <View testID={props.testID as string} />;
  };
  return { Image };
});

jest.mock('expo-glass-effect', () => {
  const { View } = require('react-native');
  return {
    GlassView: (props: Record<string, unknown>) => (
      <View testID={props.testID as string}>{props.children as ReactNode}</View>
    ),
    isGlassEffectAPIAvailable: () => false,
    isLiquidGlassAvailable: () => false,
  };
});
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return {
    BlurView: (props: Record<string, unknown>) => (
      <View testID={props.testID as string}>{props.children as ReactNode}</View>
    ),
  };
});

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

jest.mock('@/lib/permissionWarmUp', () => ({
  hasSeenPermissionWarmUp: jest.fn(async () => true),
  markSeenPermissionWarmUp: jest.fn(async () => undefined),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => false },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(async () => 'file:///mock-cache/share-card.png'),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

jest.mock('@/hooks/queries/useOnboarding', () => ({
  useSeedPetFromOnboarding: () => ({ isPending: false, seed: jest.fn(async () => undefined) }),
}));

jest.mock('@clerk/expo', () => ({
  useSignUp: () => ({ signUp: { status: 'missing_requirements' }, errors: {}, fetchStatus: 'idle' }),
}));

jest.mock('@/hooks/useRating', () => ({
  useRating: () => ({ submit: jest.fn(), submitted: false, errorKey: null, errorDetail: null }),
}));
jest.mock('@/hooks/useSetRating', () => ({
  useSetRating: () => ({ submit: jest.fn(), submitted: false, errorKey: null, errorDetail: null }),
}));

const mockTrackWithSession = jest.fn();
jest.mock('@/lib/analytics', () => ({
  track: jest.fn(),
  trackWithSession: (...args: unknown[]) => mockTrackWithSession(...args),
}));
jest.mock('@/lib/anonSession', () => ({
  getAnonSessionId: jest.fn(async () => 'anon-session-test'),
}));

const mockRequestPermissions = jest.fn(async () => true);
const mockHasNotificationPermission = jest.fn(async () => false);
jest.mock('@/lib/notifications', () => ({
  requestPermissions: () => mockRequestPermissions(),
  hasNotificationPermission: () => mockHasNotificationPermission(),
  scheduleLocal: jest.fn(),
  scheduleLocalReminder: jest.fn(),
  scheduleDailyLocalReminder: jest.fn(),
  cancelLocalReminder: jest.fn(),
  cancelScheduledRemindersByTypes: jest.fn(),
  subscribeToReminderResponses: jest.fn(() => () => undefined),
  getInitialReminderResponse: jest.fn(async () => null),
  registerMedicationNotificationCategory: jest.fn(),
}));
const mockRequestPermissionsAsync = jest.fn(async () => ({ granted: true }));
const mockGetPermissionsAsync = jest.fn(async () => ({ granted: false }));
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: () => mockRequestPermissionsAsync(),
  getPermissionsAsync: () => mockGetPermissionsAsync(),
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval', DATE: 'date', DAILY: 'daily' },
}));

const mockSaveCartoon = jest.fn(async (jobId: string, _remoteUrl: string) => ({
  jobId,
  uri: `file:///document/cartoons/${jobId}.png`,
  createdAt: '2026-07-25T12:00:00.000Z',
}));
const mockGetCartoon = jest.fn(async (_jobId: string) => null);
jest.mock('@/lib/localCartoon', () => ({
  saveCartoon: (jobId: string, remoteUrl: string) => mockSaveCartoon(jobId, remoteUrl),
  getCartoon: (jobId: string) => mockGetCartoon(jobId),
}));

const mockGenerationState: {
  status: 'idle' | 'queued' | 'processing' | 'done' | 'failed';
  portraitUrl: string | null;
  jobId: string | null;
  error: GenerationFailure | null;
} = { status: 'idle', portraitUrl: null, jobId: null, error: null };
const mockResume = jest.fn((id: string) => {
  mockGenerationState.jobId = id;
  mockGenerationState.status = 'processing';
});
const mockReset = jest.fn(() => {
  mockGenerationState.status = 'idle';
  mockGenerationState.jobId = null;
  mockGenerationState.portraitUrl = null;
  mockGenerationState.error = null;
});
jest.mock('@/hooks/useGeneration', () => ({
  useGeneration: () => ({
    status: mockGenerationState.status,
    portraitUrl: mockGenerationState.portraitUrl,
    portraits: null,
    error: mockGenerationState.error,
    jobId: mockGenerationState.jobId,
    generate: jest.fn(),
    reset: mockReset,
    retry: jest.fn(),
    resume: mockResume,
  }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';
import CaptureRoute from '@/app/capture';
import { resources } from '@/i18n/resources';
import { getPendingGeneration, markGenerationPending } from '@/lib/pendingGeneration';

const NO_DETAIL = {
  tooManyRequests: null,
  retryAfterSeconds: null,
  jobErrorCode: null,
  jobStage: null,
} as const;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockGenerationState.status = 'idle';
  mockGenerationState.portraitUrl = null;
  mockGenerationState.jobId = null;
  mockGenerationState.error = null;
});

describe('reabrir o app com um job em voo', () => {
  it('volta direto pra espera e entrega o reveal quando o job conclui', async () => {
    await markGenerationPending('job-em-voo');

    const { queryByTestId, getByTestId, rerender } = await render(<CaptureRoute />);

    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));
    await rerender(<CaptureRoute />);
    expect(getByTestId('capture-generating')).toBeTruthy();
    expect(queryByTestId('capture-camera')).toBeNull();

    mockGenerationState.status = 'done';
    mockGenerationState.portraitUrl = 'https://storage/portrait.png?sig=abc';
    await rerender(<CaptureRoute />);

    await waitFor(() => expect(getByTestId('capture-reveal')).toBeTruthy());
    expect(mockSaveCartoon).toHaveBeenCalledWith('job-em-voo', 'https://storage/portrait.png?sig=abc');
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
  });

  it('salva o cartoon no device SEM conta e sem gesto nenhum do usuário', async () => {
    mockGenerationState.status = 'done';
    mockGenerationState.jobId = 'job-1';
    mockGenerationState.portraitUrl = 'https://storage/a.png';

    await render(<CaptureRoute />);

    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalledWith('job-1', 'https://storage/a.png'));
  });

  it('job que a API não conhece mais (404) volta calado pra captura, sem laço de retomada', async () => {
    await markGenerationPending('job-fantasma');

    const { rerender, queryByTestId } = await render(<CaptureRoute />);
    await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-fantasma'));

    mockGenerationState.status = 'failed';
    mockGenerationState.error = {
      ...NO_DETAIL,
      stage: 'poll',
      status: 404,
      requestId: null,
      message: 'not found',
    };
    await rerender(<CaptureRoute />);

    await waitFor(() => expect(mockReset).toHaveBeenCalled());
    await waitFor(async () => expect(await getPendingGeneration()).toBeNull());
    await rerender(<CaptureRoute />);
    expect(queryByTestId('generation-error-mascot-screen')).toBeNull();
    expect(queryByTestId('generation-error-system-screen')).toBeNull();
  });

  it('trocar a URL remota pelo arquivo local não redispara o reveal (analytics)', async () => {
    mockGenerationState.status = 'done';
    mockGenerationState.jobId = 'job-1';
    mockGenerationState.portraitUrl = 'https://storage/a.png';

    await render(<CaptureRoute />);

    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());
    const revealed = mockTrackWithSession.mock.calls.filter(([event]) => event === 'portrait_revealed');
    expect(revealed).toHaveLength(1);
  });

  it('"Refazer foto" depois do reveal devolve a captura, não prende no cartoon salvo', async () => {
    mockGenerationState.status = 'done';
    mockGenerationState.jobId = 'job-1';
    mockGenerationState.portraitUrl = 'https://storage/a.png';
    const { getByTestId, rerender } = await render(<CaptureRoute />);
    await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());

    await act(async () => {
      fireEvent.press(getByTestId('reveal-retake'));
    });
    await rerender(<CaptureRoute />);

    await waitFor(() => expect(getByTestId('capture-camera')).toBeTruthy());
  });

  it('sem job guardado, a rota abre na captura normal', async () => {
    const { getByTestId } = await render(<CaptureRoute />);

    await waitFor(() => expect(getByTestId('capture-camera')).toBeTruthy());
    expect(mockResume).not.toHaveBeenCalled();
  });
});

it('CERCA: o corredor inteiro (retomada + salvar + reveal) não pede permissão de notificação', async () => {
  await markGenerationPending('job-em-voo');
  const { rerender } = await render(<CaptureRoute />);
  await waitFor(() => expect(mockResume).toHaveBeenCalledWith('job-em-voo'));

  mockGenerationState.status = 'done';
  mockGenerationState.portraitUrl = 'https://storage/a.png';
  await rerender(<CaptureRoute />);
  await waitFor(() => expect(mockSaveCartoon).toHaveBeenCalled());

  expect(mockRequestPermissions).not.toHaveBeenCalled();
  expect(mockHasNotificationPermission).not.toHaveBeenCalled();
  expect(mockRequestPermissionsAsync).not.toHaveBeenCalled();
  expect(mockGetPermissionsAsync).not.toHaveBeenCalled();
});

describe('CERCA: copy do funil não convida a sair nem promete aviso', () => {
  const FUNNEL_NAMESPACES = ['onboarding', 'capture', 'generation', 'consent', 'reveal', 'rating'];

  const FORBIDDEN_EVERYWHERE = [
    /\bavis(o|a|am|amos|aram|arei|ará|aremos|arão|ado|ada)\b/i,
    /notifica(ção|ções|r|remos|mos|do|da)\b/i,
    /\b(i|we)\s?(['’]|wi)?ll (let you know|notify|ping)\b/i,
    /\b(will|gonna) (let you know|notify you|ping you)\b/i,
    /\bnotification/i,
    /\bnotify you\b/i,
  ];

  const REFUSED_PHRASINGS = [
    'a gente te avisa quando ficar pronto',
    'o Nino te avisa quando terminar',
    'eu te aviso quando estiver pronto',
    'te avisamos assim que ficar pronto',
    "I'll let you know when it's ready",
    'We will let you know when it is ready',
    "We'll notify you when it's done",
    'te mando um aviso quando ficar pronto',
    'você vai receber uma notificação quando terminar',
  ];

  const LEGITIMATE_COPY = [
    'volta mais tarde',
    'espera um pouquinho',
    'tenta de novo em instantes',
    'volta daqui a pouco',
    'come back later',
    'Vamos com calma, sem pressa nenhuma.',
    'Já já fica pronto.',
    'I will tell you later',
    'Depois eu digo',
  ];

  it.each(REFUSED_PHRASINGS)('RECUSADA pelo grill, a cerca pega: %s', (phrase) => {
    expect(FORBIDDEN_EVERYWHERE.some((re) => re.test(phrase))).toBe(true);
  });

  it.each(LEGITIMATE_COPY)('copy legítima, a cerca deixa passar: %s', (phrase) => {
    expect(FORBIDDEN_EVERYWHERE.some((re) => re.test(phrase))).toBe(false);
  });

  const WAIT_NAMESPACES = ['capture.generating'];
  const FORBIDDEN_IN_WAIT = [
    /pode (sair|fechar)/i,
    /fique à vontade/i,
    /volt[ae] (depois|mais tarde)/i,
    /feel free to (leave|close)/i,
    /come back later/i,
    /leave the app/i,
  ];

  function flatten(value: unknown, path: string, out: { key: string; text: string }[]) {
    if (typeof value === 'string') {
      out.push({ key: path, text: value });
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    Object.entries(value as Record<string, unknown>).forEach(([key, child]) =>
      flatten(child, path ? `${path}.${key}` : key, out),
    );
  }

  it.each(['pt', 'en'] as const)('%s', (locale) => {
    const translation = (resources[locale].translation ?? {}) as Record<string, unknown>;
    const entries: { key: string; text: string }[] = [];
    FUNNEL_NAMESPACES.forEach((namespace) => {
      expect(translation).toHaveProperty(namespace);
      flatten(translation[namespace], namespace, entries);
    });

    expect(entries.length).toBeGreaterThan(20);
    const waitEntries = entries.filter(({ key }) =>
      WAIT_NAMESPACES.some((namespace) => key.startsWith(`${namespace}.`)),
    );
    expect(waitEntries.length).toBeGreaterThan(0);

    expect(entries.filter(({ text }) => FORBIDDEN_EVERYWHERE.some((re) => re.test(text)))).toEqual(
      [],
    );
    expect(waitEntries.filter(({ text }) => FORBIDDEN_IN_WAIT.some((re) => re.test(text)))).toEqual(
      [],
    );
  });
});

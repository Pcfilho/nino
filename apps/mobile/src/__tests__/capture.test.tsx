import type { GenerationPetIdentity } from '@nino/shared';
import type { ReactElement, ReactNode } from 'react';

import {
  classifyRatingDegradedState,
  GENERATION_ERROR_PRESENTATIONS,
  type GenerationFailure,
} from '@/lib/generationErrors';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockCaptureMessage = jest.fn();
jest.mock('@sentry/react-native', () => ({
  captureMessage: (...args: unknown[]) => mockCaptureMessage(...args),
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

const mockPermissionState: {
  value: { granted: boolean; canAskAgain: boolean; status: string; expires: string } | null;
} = { value: { granted: true, canAskAgain: true, status: 'granted', expires: 'never' } };
const mockRequestCameraPermission = jest.fn(async (..._args: unknown[]) => mockPermissionState.value);
const mockTakePictureAsync = jest.fn(async (..._args: unknown[]) => ({
  base64: 'ZmFrZS1qcGVn',
  uri: 'file:///mock/photo.jpg',
}));
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  const CameraView = React.forwardRef(function MockCameraView(
    props: Record<string, unknown>,
    ref: React.Ref<unknown>,
  ) {
    React.useImperativeHandle(ref, () => ({
      takePictureAsync: (...args: unknown[]) => mockTakePictureAsync(...args),
    }));
    const onCameraReady = props.onCameraReady as (() => void) | undefined;
    React.useEffect(() => {
      onCameraReady?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- só quer disparar 1x ao montar, como o real onCameraReady.
    }, []);
    return <View testID={props.testID as string}>{props.children as React.ReactNode}</View>;
  });
  return {
    CameraView,
    useCameraPermissions: () => [
      mockPermissionState.value,
      (...args: unknown[]) => mockRequestCameraPermission(...args),
    ],
  };
});

const mockImageBehavior: { mode: 'load' | 'error' | 'pending' } = { mode: 'load' };
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Image = (props: Record<string, unknown>) => {
    const onLoad = props.onLoad as (() => void) | undefined;
    const onError = props.onError as (() => void) | undefined;
    React.useEffect(() => {
      if (mockImageBehavior.mode === 'load') onLoad?.();
      else if (mockImageBehavior.mode === 'error') onError?.();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- só quer disparar 1x ao montar, como o onCameraReady.
    }, []);
    return <View testID={props.testID as string} source={props.source} style={props.style} />;
  };
  return { Image };
});

const mockGenerate = jest.fn();
const mockReset = jest.fn();
const mockRetryGeneration = jest.fn();
const mockResumeGeneration = jest.fn();
const mockCopyText = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/clipboard', () => ({
  copyText: (...args: unknown[]) => mockCopyText(...args),
}));
const mockGenerationState: {
  status: string;
  portraitUrl: string | null;
  portraits: { expression: string; url: string }[] | null;
  identity: GenerationPetIdentity | null;
  jobId: string | null;
  error: GenerationFailure | null;
} = {
  status: 'idle',
  portraitUrl: null,
  portraits: null,
  identity: null,
  jobId: 'job-1',
  error: null,
};

function failure(partial: Partial<GenerationFailure> & Pick<GenerationFailure, 'stage'>): GenerationFailure {
  return {
    status: null,
    requestId: null,
    message: 'raw detail that must not reach the UI',
    tooManyRequests: null,
    retryAfterSeconds: null,
    jobErrorCode: null,
    jobStage: null,
    ...partial,
  };
}
jest.mock('@/hooks/useGeneration', () => ({
  useGeneration: () => ({
    status: mockGenerationState.status,
    portraitUrl: mockGenerationState.portraitUrl,
    portraits: mockGenerationState.portraits,
    identity: mockGenerationState.identity,
    error: mockGenerationState.error,
    jobId: mockGenerationState.jobId,
    generate: mockGenerate,
    reset: mockReset,
    retry: mockRetryGeneration,
    resume: mockResumeGeneration,
  }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
  trackWithSession: (event: string, props?: Record<string, unknown>) =>
    Promise.resolve('anon-session-test').then((anonSessionId) =>
      mockTrack(event, { ...props, anon_session_id: anonSessionId }),
    ),
}));

jest.mock('@/lib/anonSession', () => ({
  getAnonSessionId: jest.fn(async () => 'anon-session-test'),
}));

const mockApiRequest = jest.fn(async (..._args: unknown[]) => ({
  enqueued: 0,
  alreadyEvaluated: false,
  reclaimed: 1,
}));
jest.mock('@/lib/api', () => ({
  API_ORIGIN: 'http://api.test',
  ApiRequestError: class ApiRequestError extends Error {},
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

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
      <View testID={props.testID as string} style={props.style as object}>
        {props.children as ReactNode}
      </View>
    ),
  };
});

const mockRequestNotificationPermissions = jest.fn(async (..._args: unknown[]) => ({
  status: 'granted',
  granted: true,
}));
const mockGetNotificationPermissions = jest.fn(async (..._args: unknown[]) => ({
  status: 'undetermined',
  granted: false,
}));
jest.mock('expo-notifications', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockRequestNotificationPermissions(...args),
  getPermissionsAsync: (...args: unknown[]) => mockGetNotificationPermissions(...args),
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async (..._args: unknown[]) => undefined),
  notificationAsync: jest.fn(async (..._args: unknown[]) => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

const mockShareAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  saveToLibraryAsync: jest.fn(async () => undefined),
}));
const mockCaptureRef = jest.fn(async (..._args: unknown[]) => 'file:///mock-cache/share-card.png');
jest.mock('react-native-view-shot', () => ({
  captureRef: (...args: unknown[]) => mockCaptureRef(...(args as [unknown])),
}));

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

const mockHasSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => true);
const mockMarkSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/permissionWarmUp', () => ({
  hasSeenPermissionWarmUp: (...args: unknown[]) => mockHasSeenPermissionWarmUp(...args),
  markSeenPermissionWarmUp: (...args: unknown[]) => mockMarkSeenPermissionWarmUp(...args),
}));

const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();
const mockLocalSearchParams: { petId?: string | string[] } = {};
const mockRouterBack = jest.fn();
const mockCanGoBack = { value: false };
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockRouterReplace(...args),
    push: (...args: unknown[]) => mockRouterPush(...args),
    back: (...args: unknown[]) => mockRouterBack(...args),
    canGoBack: () => mockCanGoBack.value,
  },
  useLocalSearchParams: () => mockLocalSearchParams,
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

const mockAuthState: { user: { id: string } | null } = { user: null };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mockAuthState.user, loading: false, getToken: async () => 'mock-token' }),
}));

const mockAnonReturnState: { resolving: boolean; destination: '/onboarding' | '/capture' | '/anon-home' } = {
  resolving: false,
  destination: '/onboarding',
};
const mockResolveDestination = jest.fn(
  async (): Promise<'/onboarding' | '/capture' | '/anon-home'> => '/onboarding',
);
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (..._args: unknown[]) => mockAnonReturnState,
  resolveAnonReturnDestination: () => mockResolveDestination(),
}));

const seedStoreSnapshots: { species: string | null; petName: string; hasVisionIdentity: boolean }[] = [];
async function recordSeedCall(..._args: unknown[]) {
  const state = useOnboardingStore.getState();
  seedStoreSnapshots.push({
    species: state.species,
    petName: state.petName,
    hasVisionIdentity: state.visionIdentity !== null,
  });
}
const mockSeed = jest.fn(recordSeedCall);
jest.mock('@/hooks/queries/useOnboarding', () => ({
  useSeedPetFromOnboarding: () => ({ isPending: false, seed: (...args: unknown[]) => mockSeed(...args) }),
}));

const mockSignUpState: { status: 'missing_requirements' | 'complete' | 'abandoned' } = {
  status: 'missing_requirements',
};
const mockCreate = jest.fn(async (..._args: unknown[]) => ({ error: null as { message: string } | null }));
const mockSendEmailCode = jest.fn(async (..._args: unknown[]) => ({ error: null as { message: string } | null }));
const mockVerifyEmailCode = jest.fn(async (..._args: unknown[]) => ({ error: null as { message: string } | null }));
const mockFinalize = jest.fn(async (..._args: unknown[]) => ({ error: null as { message: string } | null }));
jest.mock('@clerk/expo', () => ({
  useSignUp: () => ({
    signUp: {
      get status() {
        return mockSignUpState.status;
      },
      create: (...args: unknown[]) => mockCreate(...args),
      verifications: {
        sendEmailCode: (...args: unknown[]) => mockSendEmailCode(...args),
        verifyEmailCode: (...args: unknown[]) => mockVerifyEmailCode(...args),
      },
      finalize: (...args: unknown[]) => mockFinalize(...args),
    },
    errors: {},
    fetchStatus: 'idle',
  }),
}));

const mockRatingState: { submitted: boolean; errorKey: string | null } = {
  submitted: false,
  errorKey: null,
};
const ratingSubmitSucceeds = async () => {
  mockRatingState.submitted = true;
};
const mockSubmit = jest.fn(ratingSubmitSucceeds);
jest.mock('@/hooks/useRating', () => ({
  useRating: () => ({
    submit: mockSubmit,
    submitted: mockRatingState.submitted,
    errorKey: mockRatingState.errorKey,
    errorDetail: null,
  }),
}));

const mockSetRatingState: { submitted: boolean; errorKey: string | null } = {
  submitted: false,
  errorKey: null,
};
const mockSubmitSetRating = jest.fn(async () => {
  mockSetRatingState.submitted = true;
});
jest.mock('@/hooks/useSetRating', () => ({
  useSetRating: () => ({
    submit: mockSubmitSetRating,
    submitted: mockSetRatingState.submitted,
    errorKey: mockSetRatingState.errorKey,
    errorDetail: null,
  }),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

import { StyleSheet } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

import '@/i18n';
import CaptureRoute from '@/app/capture';
import { petProfileKeys } from '@/hooks/queries/usePetProfile';
import { queryClient } from '@/lib/queryClient';
import { CONSENT_POLICY_VERSION } from '@/lib/consent';
import { clearPendingConsentActionForTests } from '@/lib/pendingConsentAction';
import {
  requestReviewForGesture,
  resetReviewPromptSessionForTests,
} from '@/lib/reviewPromptGesture';
import { useConsentStore } from '@/stores/useConsentStore';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useReviewPromptGateStore } from '@/stores/useReviewPromptGateStore';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';

async function acceptConsent(_utils?: unknown) {
  await act(async () => {
    useConsentStore.setState({
      consent: { acceptedAt: new Date().toISOString(), policyVersion: CONSENT_POLICY_VERSION },
    });
  });
}

async function resolveConsentSheet(accepted: boolean) {
  await act(async () => {
    if (accepted) {
      useConsentStore.setState({
        consent: { acceptedAt: new Date().toISOString(), policyVersion: CONSENT_POLICY_VERSION },
      });
    }
    useSheetReturnStore.getState().resolveConsent({ source: 'capture', accepted });
  });
}

function countNodes(tree: unknown, type: string): number {
  const nodes = Array.isArray(tree) ? tree : [tree];
  let total = 0;
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown };
    if (candidate.type === type) total += 1;
    if (candidate.children) total += countNodes(candidate.children, type);
  }
  return total;
}

async function press(element: unknown) {
  await act(async () => {
    fireEvent.press(element as never);
  });
}

type JsonNode = { type?: string; props?: Record<string, unknown>; children?: unknown };

function findNode(tree: unknown, testID: string): JsonNode | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as JsonNode;
    if (candidate.props?.testID === testID) return candidate;
    if (candidate.children) {
      const found = findNode(candidate.children, testID);
      if (found) return found;
    }
  }
  return null;
}

function orderedTestIds(node: JsonNode | null): string[] {
  if (!node) return [];
  const ids: string[] = [];
  const visit = (n: unknown) => {
    const list = Array.isArray(n) ? n : [n];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as JsonNode;
      const testID = candidate.props?.testID;
      if (typeof testID === 'string') ids.push(testID);
      if (candidate.children) visit(candidate.children);
    }
  };
  visit(node.children);
  return ids;
}

describe('CaptureRoute', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    mockGenerationState.error = null;
    mockRetryGeneration.mockClear();
    mockCopyText.mockClear();
    mockCaptureMessage.mockClear();
    useConsentStore.setState({ consent: null });
    useSheetReturnStore.setState({ consentResolution: null });
    clearPendingConsentActionForTests();
  });

  describe('consentimento (#116 LGPD, #338 rota /consent nativa)', () => {
    beforeEach(() => {
      mockTrack.mockClear();
      mockGenerate.mockClear();
      mockReset.mockClear();
      mockRouterPush.mockClear();
      mockGenerationState.status = 'idle';
      mockGenerationState.portraitUrl = null;
    });

    it('não navega para /consent sozinha: a captura aparece e nada pede consent sem toque', async () => {
      const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

      expect(queryByTestId('consent-sheet')).toBeNull();
      expect(getByTestId('capture-camera')).toBeTruthy();
      expect(mockRouterPush).not.toHaveBeenCalledWith(
        expect.objectContaining({ pathname: '/consent' }),
      );
    });

    it('o CTA navega para /consent, e a câmera não abre antes do aceite', async () => {
      const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-camera'));

      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/consent',
        params: { source: 'capture' },
      });
      expect(queryByTestId('guided-camera')).toBeNull();
      expect(queryByTestId('guided-camera-waiting')).toBeNull();
      expect(mockGenerate).not.toHaveBeenCalled();
    });

    it('aceitar produz o Consent do contrato e só então a captura acontece', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('dev-generate'));
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/consent',
        params: { source: 'capture' },
      });
      expect(mockGenerate).not.toHaveBeenCalled();

      const before = Date.now();
      await resolveConsentSheet(true);
      const after = Date.now();

      expect(mockGenerate).toHaveBeenCalledTimes(1);
      const consent = mockGenerate.mock.calls[0][3] as { acceptedAt: string; policyVersion: string };
      expect(consent.policyVersion).toBe(CONSENT_POLICY_VERSION);
      const acceptedAt = Date.parse(consent.acceptedAt);
      expect(Number.isNaN(acceptedAt)).toBe(false);
      expect(acceptedAt).toBeGreaterThanOrEqual(before - 1000);
      expect(acceptedAt).toBeLessThanOrEqual(after + 1000);
    });

    it('recusar volta sem drama: nenhum consent, nenhuma captura, e o CTA continua valendo', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-camera'));
      await resolveConsentSheet(false);

      expect(useConsentStore.getState().consent).toBeNull();
      expect(mockGenerate).not.toHaveBeenCalled();

      await press(getByTestId('capture-camera'));
      expect(mockRouterPush).toHaveBeenCalledTimes(2);
    });

    it('a volta do warm-up de permissão navega para /consent, não abre a câmera', async () => {
      const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        useSheetReturnStore.getState().completePermissionWarmUp({ kind: 'camera', source: 'capture' });
      });

      expect(queryByTestId('guided-camera')).toBeNull();
      expect(queryByTestId('guided-camera-waiting')).toBeNull();
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/consent',
        params: { source: 'capture' },
      });

      await resolveConsentSheet(true);

      expect(getByTestId('guided-camera')).toBeTruthy();
    });

    it('a volta do warm-up da galeria também espera o consent antes de abrir o picker', async () => {
      (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockClear();
      await render(<CaptureRoute />);

      await act(async () => {
        useSheetReturnStore
          .getState()
          .completePermissionWarmUp({ kind: 'photoLibrary', source: 'capture' });
      });

      expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/consent',
        params: { source: 'capture' },
      });

      await resolveConsentSheet(true);

      await waitFor(() =>
        expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalled(),
      );
    });

    it('a ação retomada usa o Consent recém-aceito, não um velho', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('dev-generate'));
      await resolveConsentSheet(true);

      expect(mockGenerate).toHaveBeenCalledTimes(1);
      const consent = useConsentStore.getState().consent;
      expect(mockGenerate.mock.calls[0][3]).toEqual(consent);
    });

    it('sem consent, nenhum CTA de captura chama generate', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      for (const id of ['dev-generate', 'dev-generate-set', 'capture-camera', 'capture-library']) {
        await press(getByTestId(id));
        await resolveConsentSheet(false);
      }

      expect(mockGenerate).not.toHaveBeenCalled();
      expect(useConsentStore.getState().consent).toBeNull();
    });
  });

  describe('estado idle (sem portraitUrl)', () => {
    beforeEach(() => {
      mockTrack.mockClear();
      mockGenerate.mockClear();
      mockReset.mockClear();
      mockRequestCameraPermission.mockClear();
      mockTakePictureAsync.mockClear();
      mockPermissionState.value = { granted: true, canAskAgain: true, status: 'granted', expires: 'never' };
      mockGenerationState.status = 'idle';
      mockGenerationState.portraitUrl = null;
      mockHasSeenPermissionWarmUp.mockClear();
      mockMarkSeenPermissionWarmUp.mockClear();
      mockHasSeenPermissionWarmUp.mockResolvedValue(true);
      useSheetReturnStore.getState().consumePermissionAction();
      useSheetReturnStore.getState().consumeSignUpCompletion();
    });

    it('renderiza os botões de câmera e galeria após aceitar o consentimento', async () => {
      const utils = await render(<CaptureRoute />);
      await acceptConsent(utils);
      const { getByTestId } = utils;

      expect(getByTestId('capture-camera')).toBeTruthy();
      expect(getByTestId('capture-library')).toBeTruthy();
      expect(getByTestId('dev-generate')).toBeTruthy();
      expect(getByTestId('dev-generate-set')).toBeTruthy();
    });

    it('renderiza 403 como tela de sistema, sem rosto nem retry', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'enqueue',
        status: 403,
        requestId: 'req-cloud-123',
        message: 'raw forbidden detail',
      });

      const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('generation-error-system-screen')).toBeTruthy();
      expect(queryByTestId('generation-error-guide')).toBeNull();
      expect(getByText('Atualize o app para continuar')).toBeTruthy();
      expect(
        getByText(
          'Seu app precisa de uma atualização pra continuar. Baixa a versão mais recente e tenta de novo.'
        )
      ).toBeTruthy();
      expect(queryByTestId('consent-sheet')).toBeNull();
      expect(queryByTestId('capture-camera')).toBeNull();
      expect(within(getByTestId('generation-error-reset')).queryByTestId('button-gradient')).toBeNull();

      await fireEvent.press(getByTestId('generation-error-reset'));
      expect(mockReset).toHaveBeenCalledTimes(1);
      expect(queryByTestId('generation-error-retry')).toBeNull();
      expect(mockTrack).toHaveBeenCalledWith('generation_failed', {
        stage: 'enqueue',
        status: 403,
        request_id: 'req-cloud-123',
        degraded_kind: 'unauthorized',
        quota_bucket: null,
        retry_after_seconds: null,
        job_error_code: null,
        anon_session_id: 'anon-session-test',
      });
      expect(mockCaptureMessage).toHaveBeenCalledWith(
        'generation_failed',
        expect.objectContaining({ tags: { stage: 'enqueue', degraded_kind: 'unauthorized' } }),
      );
    });

    it('mantém câmera e galeria visíveis com falha de rede em banner, sem a TELA do Nino, e faz retry', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'poll',
        status: null,
        requestId: null,
        message: 'network down',
      });

      const utils = await render(<CaptureRoute />);
      await acceptConsent(utils);

      expect(utils.getByTestId('generation-error-banner')).toBeTruthy();
      expect(utils.getByTestId('capture-camera')).toBeTruthy();
      expect(utils.getByTestId('capture-library')).toBeTruthy();
      expect(utils.queryByTestId('generation-error-guide')).toBeNull();

      await act(async () => {
        fireEvent.press(utils.getByTestId('generation-error-banner'));
        fireEvent.press(utils.getByTestId('generation-error-banner'));
      });
      expect(mockRetryGeneration).toHaveBeenCalledTimes(1);
    });

    it('o banner de erro tem a cara do Nino, não uma barra vermelha genérica (#387)', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'poll',
        status: null,
        requestId: null,
        message: 'network down',
      });

      const utils = await render(<CaptureRoute />);
      await acceptConsent(utils);
      const banner = utils.getByTestId('generation-error-banner');

      const sticker = within(banner).getByTestId('generation-error-banner-sticker');

      expect(sticker.props.source).toBe(
        require('../../assets/emoji/nino-emoji-preocupado.png') as unknown
      );
      expect(StyleSheet.flatten(sticker.props.style)?.width).toBeGreaterThanOrEqual(24);

      expect(banner.props.className).toContain('rounded-card');

      const withClassName = banner.queryAll((n) => typeof n.props.className === 'string');
      expect(withClassName.length).toBeGreaterThan(0);
      expect(
        banner.queryAll((n) => String(n.props.className ?? '').includes('bg-destructive'))
      ).toHaveLength(0);
    });

    describe('estados degradados de cota e falha (#344)', () => {
      const quotaBody = (bucket: 'acquisition' | 'regeneration' | 'session') => ({
        statusCode: 429,
        error: 'Too Many Requests',
        code: `generation_${bucket}_quota_exhausted`,
        bucket,
        limit: bucket === 'acquisition' ? 15 : 10,
        requestId: 'req-quota',
      });
      const rateLimitBody = {
        statusCode: 429,
        message: 'ThrottlerException: Too Many Requests',
        requestId: 'req-burst',
      };

      const RAW_WIRE =
        /statusCode|ThrottlerException|Too Many Requests|quota_exhausted|guard_|generation_failed|\b429\b/;

      function renderedText(json: unknown): string {
        return JSON.stringify(json);
      }

      it.each([
        [
          'aquisição esgotada',
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('acquisition') } },
          'generation-error-state-quota-acquisition',
          'Fiquei sem tinta',
          'Desenhei tanto que a tinta acabou. Volta mais tarde que eu faço o teu.',
        ],
        [
          'regeração esgotada',
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('regeneration') } },
          'generation-error-state-quota-regeneration',
          'Chega de desenho por ora',
          'Já fiz uns quantos pra você. Guarda o que saiu e volta pra gente tentar outros.',
        ],
        [
          'limite por sessão',
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('session') } },
          'generation-error-state-quota-session',
          'Descansando o lápis',
          'Desenhei bastante nesta sessão. Volta depois que eu pego o lápis de novo.',
        ],
        [
          'rate-limit de burst (sem code) — o mais provável em produção',
          { tooManyRequests: { kind: 'rate-limit' as const, body: rateLimitBody }, retryAfterSeconds: 42 },
          'generation-error-state-rate-limit',
          'Calma no lápis',
          'Tô desenhando rápido demais. Espera um pouquinho e toca de novo.',
        ],
        [
          '429 de formato desconhecido',
          { tooManyRequests: null },
          'generation-error-state-too-many-requests',
          'Preciso de uma pausa',
          'Não consigo desenhar agora. Volta daqui a pouco que eu tento de novo.',
        ],
      ])('%s tem estado próprio, na voz do Nino, sem string crua', async (
        _label,
        detail,
        stateTestId,
        title,
        body,
      ) => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 429,
          requestId: null,
          message: 'ThrottlerException: Too Many Requests',
          ...(detail as unknown as Partial<GenerationFailure>),
        });

        const utils = await render(<CaptureRoute />);

        expect(utils.getByTestId(stateTestId)).toBeTruthy();
        expect(utils.getByTestId('generation-error-guide')).toBeTruthy();
        expect(utils.getByText(title)).toBeTruthy();
        expect(utils.getByText(body)).toBeTruthy();
        expect(renderedText(utils.toJSON())).not.toMatch(RAW_WIRE);
      });

      it('cota estourada não oferece retry (esperar não fura a janela diária); burst oferece', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 429,
          tooManyRequests: { kind: 'quota', body: quotaBody('acquisition') } as never,
        });
        const quotaUtils = await render(<CaptureRoute />);
        expect(quotaUtils.queryByTestId('generation-error-retry')).toBeNull();
        expect(quotaUtils.queryByTestId('generation-error-retake')).toBeNull();
        await fireEvent.press(quotaUtils.getByTestId('generation-error-reset'));
        expect(mockReset).toHaveBeenCalledTimes(1);

        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 429,
          tooManyRequests: { kind: 'rate-limit', body: rateLimitBody } as never,
        });
        const burstUtils = await render(<CaptureRoute />);
        expect(burstUtils.getByTestId('generation-error-retry')).toBeTruthy();
        await act(async () => {
          fireEvent.press(burstUtils.getByTestId('generation-error-retry'));
        });
        expect(mockRetryGeneration).toHaveBeenCalledTimes(1);
      });

      it('nenhuma fala do degradado promete tempo de retorno', async () => {
        const promisedTime = /\d+\s*(s\b|seg|min|hor)/i;
        for (const detail of [
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('acquisition') } },
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('regeneration') } },
          { tooManyRequests: { kind: 'quota' as const, body: quotaBody('session') } },
          { tooManyRequests: { kind: 'rate-limit' as const, body: rateLimitBody }, retryAfterSeconds: 42 },
          { tooManyRequests: null },
        ]) {
          mockGenerationState.status = 'failed';
          mockGenerationState.error = failure({
            stage: 'enqueue',
            status: 429,
            ...(detail as unknown as Partial<GenerationFailure>),
          });
          const utils = await render(<CaptureRoute />);
          expect(renderedText(utils.toJSON())).not.toMatch(promisedTime);
        }
      });

      it('o degradado NUNCA pede permissão de notificação (ADR 0002: o tiro único é da saúde)', async () => {
        for (const error of [
          failure({ stage: 'enqueue', status: 429, tooManyRequests: null }),
          failure({
            stage: 'enqueue',
            status: 429,
            tooManyRequests: { kind: 'quota', body: quotaBody('acquisition') } as never,
          }),
          failure({ stage: 'job', jobErrorCode: 'generation_failed' }),
          failure({ stage: 'poll', status: 500 }),
        ]) {
          mockGenerationState.status = 'failed';
          mockGenerationState.error = error;
          await render(<CaptureRoute />);
        }

        expect(mockRequestNotificationPermissions).not.toHaveBeenCalled();
        expect(mockGetNotificationPermissions).not.toHaveBeenCalled();
      });

      it('as apresentações de erro são exatamente três — nova apresentação exige rosto declarado (#388)', () => {
        expect([...GENERATION_ERROR_PRESENTATIONS].sort()).toEqual(['banner', 'mascot', 'system']);
      });

      it('apresentação `mascot` tem rosto: NinoGuide de palco (#388)', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 429,
          tooManyRequests: { kind: 'quota', body: quotaBody('acquisition') } as never,
        });

        const utils = await render(<CaptureRoute />);
        expect(utils.getByTestId('generation-error-guide')).toBeTruthy();
      });

      it('apresentação `banner` tem rosto: sticker do #387 sobre a tela que já tem o mascote (#388)', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'poll',
          status: null,
          requestId: null,
          message: 'network down',
        });

        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        expect(utils.getByTestId('generation-error-banner-sticker')).toBeTruthy();
        expect(utils.getByTestId('capture-mascot-hint')).toBeTruthy();
      });

      it('apresentação `system` é a exceção sem rosto, e não é tela muda: título + corpo (#388)', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 403,
          requestId: 'req-cloud-123',
          message: 'raw forbidden detail',
        });

        const utils = await render(<CaptureRoute />);
        expect(utils.getByTestId('generation-error-system-screen')).toBeTruthy();
        expect(utils.getByTestId('generation-error-title')).toBeTruthy();
        expect(utils.getByTestId('generation-error-system-copy')).toBeTruthy();
        expect(utils.queryByTestId('generation-error-guide')).toBeNull();
      });

      it('falha do pipeline é estado desenhado com retry, não string crua', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'job',
          requestId: 'req-pipeline',
          message: 'generation_failed',
          jobErrorCode: 'generation_failed',
        });

        const utils = await render(<CaptureRoute />);

        expect(utils.getByTestId('generation-error-state-job-pipeline')).toBeTruthy();
        expect(utils.getByText('Não consegui terminar o cartoon dessa vez. Tenta de novo?')).toBeTruthy();
        expect(utils.getByTestId('generation-error-retry')).toBeTruthy();
        expect(renderedText(utils.toJSON())).not.toMatch(RAW_WIRE);
      });

      it.each([
        [
          'guard_no_pet',
          'generation-error-guard-no-pet',
          'Não vi nenhum bichinho nessa foto. Manda uma com ele bem no meio do quadro.',
        ],
        [
          'guard_human_subject',
          'generation-error-guard-human-subject',
          'Essa é você! Eu quero o teu pet. Manda uma com só ele no quadro.',
        ],
        [
          'guard_multiple_pets',
          'generation-error-guard-multiple-pets',
          'Tem mais de um bichinho aí. Manda uma com um só, que eu capricho nele.',
        ],
        [
          'guard_pet_not_identifiable',
          'generation-error-guard-not-identifiable',
          'Achei o bichinho, mas tá difícil de enxergar. Chega mais perto, com mais luz.',
        ],
      ] as const)('%s pede foto nova com a dica DELE', async (jobErrorCode, reasonTestId, fala) => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({ stage: 'job', message: jobErrorCode, jobErrorCode });

        const utils = await render(<CaptureRoute />);

        expect(utils.getByTestId('generation-error-state-job-photo')).toBeTruthy();
        expect(utils.getByTestId(reasonTestId)).toBeTruthy();
        expect(utils.getByText(fala)).toBeTruthy();
        expect(within(utils.getByTestId('generation-error-reset')).getByTestId('button-gradient')).toBeTruthy();
        expect(renderedText(utils.toJSON())).not.toMatch(RAW_WIRE);
      });

      it.each(['qc_missing_alpha', 'qc_retry_budget_exhausted', 'generation_failed'] as const)(
        '%s NÃO pede foto nova (o problema não é a foto dele)',
        async (jobErrorCode) => {
          mockGenerationState.status = 'failed';
          mockGenerationState.error = failure({ stage: 'job', message: jobErrorCode, jobErrorCode });

          const utils = await render(<CaptureRoute />);

          expect(utils.getByTestId('generation-error-state-job-pipeline')).toBeTruthy();
          expect(utils.queryByTestId('generation-error-state-job-photo')).toBeNull();
          expect(
            utils.getByText('Não consegui terminar o cartoon dessa vez. Tenta de novo?'),
          ).toBeTruthy();
          for (const dica of [
            'Não vi nenhum bichinho nessa foto. Manda uma com ele bem no meio do quadro.',
            'Essa é você! Eu quero o teu pet. Manda uma com só ele no quadro.',
            'Tem mais de um bichinho aí. Manda uma com um só, que eu capricho nele.',
            'Achei o bichinho, mas tá difícil de enxergar. Chega mais perto, com mais luz.',
          ]) {
            expect(utils.queryByText(dica)).toBeNull();
          }
          expect(renderedText(utils.toJSON())).not.toMatch(RAW_WIRE);
        },
      );

      it('timeout/queda de rede continua degradando em banner, sem tirar a captura da tela', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({ stage: 'poll', message: 'Network request timed out' });

        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);

        expect(utils.getByTestId('generation-error-banner')).toBeTruthy();
        expect(utils.getByText('Parece que a conexão oscilou. Tenta de novo em instantes.')).toBeTruthy();
        expect(renderedText(utils.toJSON())).not.toMatch(/Network request timed out/);
      });

      it('manda o balde e o Retry-After pra telemetria, sem nunca imprimi-los', async () => {
        mockGenerationState.status = 'failed';
        mockGenerationState.error = failure({
          stage: 'enqueue',
          status: 429,
          requestId: 'req-burst',
          tooManyRequests: { kind: 'rate-limit', body: rateLimitBody } as never,
          retryAfterSeconds: 42,
        });

        await render(<CaptureRoute />);

        expect(mockTrack).toHaveBeenCalledWith(
          'generation_failed',
          expect.objectContaining({
            degraded_kind: 'rate-limit',
            quota_bucket: null,
            retry_after_seconds: 42,
          }),
        );
      });
    });

    it('renderiza 400 como retake primário no palco do mascote, sem retry duplicado', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'enqueue',
        status: 400,
        requestId: 'req-invalid-400',
        message: 'invalid photo',
      });

      const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

      const content = getByTestId('generation-error-content');
      expect(getByTestId('generation-error-guide')).toBeTruthy();
      expect(within(getByTestId('generation-error-reset')).getByTestId('button-gradient')).toBeTruthy();
      expect(
        getByText(
          'Não consegui usar essa foto. Tenta outra, de preferência com boa luz e o focinho bem visível.'
        )
      ).toBeTruthy();
      expect(getByTestId('generation-error-reset')).toBeTruthy();
      expect(getByText('Escolher outra foto')).toBeTruthy();
      expect(queryByTestId('generation-error-retry')).toBeNull();
      expect(queryByTestId('generation-error-retake')).toBeNull();
      await fireEvent.press(getByTestId('generation-error-reset'));
      expect(mockReset).toHaveBeenCalledTimes(1);
      expect(content.props.className).not.toContain('bg-muted');
      expect(content.props.className).not.toContain('rounded-card');
      expect(queryByTestId('generation-error-system-screen')).toBeNull();
    });

    it('renderiza 500 como mascote com copy do servidor e protege retry duplo', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'poll',
        status: 500,
        requestId: null,
        message: 'server exploded',
      });

      const utils = await render(<CaptureRoute />);
      expect(utils.getByTestId('generation-error-mascot-screen')).toBeTruthy();
      expect(utils.getByTestId('generation-error-guide')).toBeTruthy();
      expect(utils.getByText('Deu um contratempo aqui do meu lado. Tenta de novo em instantes.')).toBeTruthy();
      expect(within(utils.getByTestId('generation-error-retry')).getByTestId('button-gradient')).toBeTruthy();

      await act(async () => {
        fireEvent.press(utils.getByTestId('generation-error-retry'));
        fireEvent.press(utils.getByTestId('generation-error-retry'));
      });
      expect(mockRetryGeneration).toHaveBeenCalledTimes(1);
      expect(utils.getByTestId('generation-error-retake')).toBeTruthy();
    });

    it('renderiza e copia o request ID de uma falha do job', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'job',
        status: null,
        requestId: 'req-job-123',
        message: 'worker failed',
      });

      const utils = await render(<CaptureRoute />);

      expect(utils.getByText('ID: req-job-123 · toque para copiar')).toBeTruthy();
      await act(async () => {
        fireEvent.press(utils.getByTestId('generation-error-request-id'));
      });

      expect(mockCopyText).toHaveBeenCalledWith('req-job-123');
      expect(utils.getByText('ID copiado')).toBeTruthy();
    });

    it('mantém o label original quando copiar o request ID falha', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'job',
        status: null,
        requestId: 'req-job-rejected',
        message: 'worker failed',
      });
      mockCopyText.mockRejectedValueOnce(new Error('clipboard unavailable'));

      const utils = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(utils.getByTestId('generation-error-request-id'));
      });

      expect(mockCopyText).toHaveBeenCalledWith('req-job-rejected');
      expect(utils.getByText('ID: req-job-rejected · toque para copiar')).toBeTruthy();
      expect(utils.queryByText('ID copiado')).toBeNull();
    });

    it('manda anonSessionId no photo_uploaded do fluxo real (galeria), não só nos botões dev', async () => {
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
        canceled: false,
        assets: [{ base64: 'QUFB', mimeType: 'image/jpeg' }],
      });

      const utils = await render(<CaptureRoute />);
      await acceptConsent(utils);
      const { getByTestId } = utils;

      await act(async () => {
        fireEvent.press(getByTestId('capture-library'));
      });

      await waitFor(() =>
        expect(mockTrack).toHaveBeenCalledWith('photo_picked', {
          source: 'library',
          anon_session_id: 'anon-session-test',
        }),
      );
      expect(mockTrack).not.toHaveBeenCalledWith('photo_uploaded', expect.anything());
      expect(mockGenerate).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.press(getByTestId('photo-confirm-use'));
      });

      expect(mockTrack).toHaveBeenCalledWith('photo_confirmed', {
        source: 'library',
        anon_session_id: 'anon-session-test',
        guided_retry_reason: null,
      });
      expect(mockTrack).toHaveBeenCalledWith('photo_uploaded', {
        source: 'library',
        anon_session_id: 'anon-session-test',
      });
      expect(mockGenerate).toHaveBeenCalled();
    });

    describe('confirmação da foto antes do generate (#291)', () => {
      it('mostra a prévia da galeria com o CTA "Escolher outra" e não gera até confirmar', async () => {
        (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
          canceled: false,
          assets: [{ base64: 'QUFB', mimeType: 'image/jpeg' }],
        });
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-library'));
        });

        expect(getByTestId('photo-confirm')).toBeTruthy();
        expect(getByTestId('photo-confirm-preview-frame')).toBeTruthy();
        expect(getByTestId('photo-confirm-preview')).toBeTruthy();
        expect(getByTestId('photo-confirm-retake').props).toBeTruthy();
        expect(queryByTestId('capture-library')).toBeNull();
        expect(mockGenerate).not.toHaveBeenCalled();
      });

      it('dois toques em "Usar essa foto" antes do re-render disparam generate() só uma vez (#294)', async () => {
        (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
          canceled: false,
          assets: [{ base64: 'QUFB', mimeType: 'image/jpeg' }],
        });
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-library'));
        });

        await act(async () => {
          fireEvent.press(getByTestId('photo-confirm-use'));
          fireEvent.press(getByTestId('photo-confirm-use'));
        });

        expect(mockGenerate).toHaveBeenCalledTimes(1);
        expect(
          mockTrack.mock.calls.filter(([event]) => event === 'photo_confirmed').length,
        ).toBe(1);
        expect(
          mockTrack.mock.calls.filter(([event]) => event === 'photo_uploaded').length,
        ).toBe(1);
      });

      it('"Escolher outra" dispara photo_retaken e relança o picker da galeria, sem gerar', async () => {
        (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
          canceled: false,
          assets: [{ base64: 'QUFB', mimeType: 'image/jpeg' }],
        });
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-library'));
        });
        (ImagePicker.launchImageLibraryAsync as jest.Mock).mockClear();

        await act(async () => {
          fireEvent.press(getByTestId('photo-confirm-retake'));
        });

        expect(mockTrack).toHaveBeenCalledWith('photo_retaken', {
          source: 'library',
          anon_session_id: 'anon-session-test',
        });
        expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
        expect(mockGenerate).not.toHaveBeenCalled();
      });

      it('câmera guiada: "Tirar outra" dispara photo_retaken e reabre a câmera guiada, sem gerar', async () => {
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('guided-camera-shutter'));
        });

        expect(getByTestId('photo-confirm')).toBeTruthy();
        expect(getByTestId('photo-confirm-retake')).toBeTruthy();

        await act(async () => {
          fireEvent.press(getByTestId('photo-confirm-retake'));
        });

        expect(mockTrack).toHaveBeenCalledWith('photo_retaken', {
          source: 'camera',
          anon_session_id: 'anon-session-test',
        });
        expect(getByTestId('guided-camera')).toBeTruthy();
        expect(queryByTestId('photo-confirm')).toBeNull();
        expect(mockGenerate).not.toHaveBeenCalled();
      });
    });

    describe('câmera guiada (#6)', () => {
      it('abre a câmera guiada ao tocar em Tirar foto e dispara capture_started quando a permissão já está concedida', async () => {
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });

        expect(getByTestId('guided-camera')).toBeTruthy();
        expect(getByTestId('guided-camera-frame')).toBeTruthy();
        expect(queryByTestId('capture-library')).toBeNull();
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('capture_started', { anon_session_id: 'anon-session-test' }),
        );
      });

      it('captura a foto no obturador, dispara photo_taken/photo_picked e espera confirmação antes de gerar', async () => {
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('guided-camera-shutter'));
        });

        expect(mockTakePictureAsync).toHaveBeenCalled();
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('photo_taken', { anon_session_id: 'anon-session-test' }),
        );
        expect(mockTrack).toHaveBeenCalledWith('photo_picked', {
          source: 'camera',
          anon_session_id: 'anon-session-test',
        });
        expect(queryByTestId('guided-camera')).toBeNull();
        expect(getByTestId('photo-confirm')).toBeTruthy();
        expect(mockTrack).not.toHaveBeenCalledWith('photo_uploaded', expect.anything());
        expect(mockGenerate).not.toHaveBeenCalled();

        await act(async () => {
          fireEvent.press(getByTestId('photo-confirm-use'));
        });

        expect(mockTrack).toHaveBeenCalledWith('photo_confirmed', {
          source: 'camera',
          anon_session_id: 'anon-session-test',
          guided_retry_reason: null,
        });
        expect(mockTrack).toHaveBeenCalledWith('photo_uploaded', {
          source: 'camera',
          anon_session_id: 'anon-session-test',
        });
        expect(mockGenerate).toHaveBeenCalledWith(
          'data:image/jpeg;base64,ZmFrZS1qcGVn',
          'pixar',
          'single',
          expect.objectContaining({ policyVersion: 'draft-2026-07-19' }),
          null,
        );
        expect(queryByTestId('photo-confirm')).toBeNull();
      });

      it('vindo do Perfil, leva o petId da rota até o generate', async () => {
        mockLocalSearchParams.petId = 'pet-1';
        try {
          const utils = await render(<CaptureRoute />);
          await acceptConsent(utils);
          const { getByTestId } = utils;

          await act(async () => {
            fireEvent.press(getByTestId('capture-camera'));
          });
          await act(async () => {
            fireEvent.press(getByTestId('guided-camera-shutter'));
          });
          await act(async () => {
            fireEvent.press(getByTestId('photo-confirm-use'));
          });

          expect(mockGenerate).toHaveBeenCalledWith(
            expect.any(String),
            'pixar',
            'single',
            expect.objectContaining({ policyVersion: 'draft-2026-07-19' }),
            'pet-1',
          );
        } finally {
          delete mockLocalSearchParams.petId;
        }
      });

      it('cancela a câmera guiada e volta pros botões sem chamar generate', async () => {
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('guided-camera-cancel'));
        });

        expect(queryByTestId('guided-camera')).toBeNull();
        expect(getByTestId('capture-camera')).toBeTruthy();
        expect(mockGenerate).not.toHaveBeenCalled();
      });

      it('degrada pra capture-permission-denied quando a permissão de câmera é negada', async () => {
        mockPermissionState.value = { granted: false, canAskAgain: true, status: 'denied', expires: 'never' };
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);
        const { getByTestId, queryByTestId } = utils;

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });
        await waitFor(() => expect(mockRequestCameraPermission).toHaveBeenCalled());
        await waitFor(() => expect(queryByTestId('guided-camera')).toBeNull());

        expect(getByTestId('capture-permission-denied')).toBeTruthy();
        expect(mockGenerate).not.toHaveBeenCalled();
      });
    });

    describe('warm-up antes de toda permissão (#17)', () => {
      beforeEach(() => {
        mockHasSeenPermissionWarmUp.mockResolvedValue(false);
        (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockClear();
      });

      it('abre a rota formSheet de warm-up da câmera antes de abrir a câmera guiada', async () => {
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await acceptConsent({ getByTestId });

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });

        expect(queryByTestId('guided-camera')).toBeNull();
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('permission_warmup_shown', {
            kind: 'camera',
            anon_session_id: 'anon-session-test',
          }),
        );

        expect(mockRouterPush).toHaveBeenCalledWith({
          pathname: '/permission-warmup',
          params: { kind: 'camera', source: 'capture' },
        });
      });

      it('mantém a câmera fechada enquanto a rota de warm-up está aberta', async () => {
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await acceptConsent({ getByTestId });

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });
        expect(queryByTestId('guided-camera')).toBeNull();
        expect(mockRequestCameraPermission).not.toHaveBeenCalled();
      });

      it('abre a rota formSheet de warm-up da galeria antes de abrir o picker', async () => {
        const { getByTestId } = await render(<CaptureRoute />);
        await acceptConsent({ getByTestId });

        await act(async () => {
          fireEvent.press(getByTestId('capture-library'));
        });

        expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
        expect(mockRouterPush).toHaveBeenCalledWith({
          pathname: '/permission-warmup',
          params: { kind: 'photoLibrary', source: 'capture' },
        });
      });

      it('mantém o picker fechado enquanto a rota de warm-up da galeria está aberta', async () => {
        const { getByTestId } = await render(<CaptureRoute />);
        await acceptConsent({ getByTestId });

        await act(async () => {
          fireEvent.press(getByTestId('capture-library'));
        });
        expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
      });

      it('pula o warm-up e abre a câmera guiada direto quando já foi visto nesta instalação', async () => {
        mockHasSeenPermissionWarmUp.mockResolvedValue(true);
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await acceptConsent({ getByTestId });

        await act(async () => {
          fireEvent.press(getByTestId('capture-camera'));
        });

        expect(queryByTestId('permission-warmup-camera')).toBeNull();
        expect(getByTestId('guided-camera')).toBeTruthy();
      });

      it('consome apenas o retorno da rota formSheet destinado à captura', async () => {
        const utils = await render(<CaptureRoute />);
        await acceptConsent(utils);

        await act(async () => {
          useSheetReturnStore.getState().completePermissionWarmUp({ kind: 'camera', source: 'capture' });
        });

        expect(utils.getByTestId('guided-camera')).toBeTruthy();
      });
    });
  });

  describe('estado done (com portraitUrl)', () => {
    beforeEach(() => {
      mockTrack.mockClear();
      mockReset.mockClear();
      mockSubmit.mockClear();
      mockSubmit.mockImplementation(ratingSubmitSucceeds);
      mockStoreReviewAvailable.mockClear();
      mockRequestReview.mockClear();
      mockHasPromptedForReview.mockClear();
      mockMarkPromptedForReview.mockClear();
      mockStoreReviewAvailable.mockResolvedValue(true);
      mockRequestReview.mockResolvedValue(undefined);
      mockHasPromptedForReview.mockResolvedValue(false);
      mockMarkPromptedForReview.mockResolvedValue(undefined);
      mockRatingState.submitted = false;
      mockRatingState.errorKey = null;
      mockGenerationState.status = 'done';
      mockGenerationState.portraitUrl = 'http://x/heroi.png';
      mockGenerationState.jobId = 'job-1';
      mockAuthState.user = null;
      mockAnonReturnState.resolving = false;
      mockAnonReturnState.destination = '/onboarding';
      mockRouterReplace.mockClear();
      mockRouterPush.mockClear();
      mockSeed.mockClear();
      mockSeed.mockImplementation(recordSeedCall);
      mockApiRequest.mockReset();
      mockApiRequest.mockResolvedValue({ enqueued: 0, alreadyEvaluated: false, reclaimed: 1 });
      mockSignUpState.status = 'missing_requirements';
      mockCreate.mockClear();
      mockCreate.mockResolvedValue({ error: null });
      mockSendEmailCode.mockClear();
      mockSendEmailCode.mockResolvedValue({ error: null });
      mockVerifyEmailCode.mockClear();
      mockVerifyEmailCode.mockResolvedValue({ error: null });
      mockFinalize.mockClear();
      mockFinalize.mockResolvedValue({ error: null });
      useReviewPromptGateStore.getState().resetReviewPromptGate();
      resetReviewPromptSessionForTests();
      mockGenerationState.identity = null;
      mockGenerationState.jobId = 'job-1';
      useOnboardingStore.getState().reset();
      seedStoreSnapshots.length = 0;
    });

    describe('cerca: rating falhando no reveal não vaza vocabulário do wire (#344)', () => {
      const RAW_WIRE =
        /statusCode|ThrottlerException|Too Many Requests|quota_exhausted|guard_|generation_failed|\b429\b|falhou \(/;

      it.each([429, 500, 404, 400, null])(
        'falha %s do rating vira copy traduzida na tela, nunca o texto cru',
        async (status) => {
          mockRatingState.errorKey = classifyRatingDegradedState(status).bodyKey;

          const { getByTestId, toJSON } = await render(<CaptureRoute />);

          const rendered = JSON.stringify(toJSON());
          expect(getByTestId('rating-error')).toBeTruthy();
          expect(rendered).not.toMatch(RAW_WIRE);
          expect(rendered).not.toMatch(/rating\.error\.|generation\.error\./);
        },
      );

      it('o 429 do rating fala como um 429, sem takeover: segue linha inline no reveal', async () => {
        mockRatingState.errorKey = classifyRatingDegradedState(429).bodyKey;

        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('rating-error')).toBeTruthy();
        expect(getByText('Recebi rápido demais e não consegui registrar. Toca de novo.')).toBeTruthy();
        expect(getByTestId('capture-reveal')).toBeTruthy();
        expect(queryByTestId('generation-error-state-too-many-requests')).toBeNull();
      });
    });

    it('renderiza o rating com stickers do Nino e sem os emojis antigos', async () => {
      const { getByTestId, getByText, queryByTestId, queryByText } = await render(<CaptureRoute />);

      expect(getByTestId('rating-legal')).toBeTruthy();
      expect(getByTestId('rating-ruim')).toBeTruthy();
      expect(getByTestId('rating-legal-sticker')).toBeTruthy();
      expect(getByTestId('rating-ruim-sticker')).toBeTruthy();
      expect(getByText('A cara dele!')).toBeTruthy();
      expect(getByText('Não ficou')).toBeTruthy();
      expect(queryByText('👍')).toBeNull();
      expect(queryByText('👎')).toBeNull();
      expect(queryByTestId('rating-submit')).toBeNull();
    });

    it('dispara portrait_revealed e rating_prompted ao montar o reveal (#4)', async () => {
      await render(<CaptureRoute />);

      await waitFor(() =>
        expect(mockTrack).toHaveBeenCalledWith('portrait_revealed', {
          anon_session_id: 'anon-session-test',
          generation_job_id: 'job-1',
        }),
      );
      expect(mockTrack).toHaveBeenCalledWith('rating_prompted', {
        anon_session_id: 'anon-session-test',
        generation_job_id: 'job-1',
      });
    });

    it('navega pro sheet nativo de formato ao tocar o CTA de share, com o portraitUrl como param (#5/#157)', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('reveal-share'));
      });

      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/share-format',
        params: { portraitUrl: 'http://x/heroi.png', jobId: 'job-1', intent: 'share' },
      });
    });

    it('navega pro mesmo sheet com intent=save ao tocar o CTA de salvar (#340)', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('reveal-save'));
      });

      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/share-format',
        params: { portraitUrl: 'http://x/heroi.png', jobId: 'job-1', intent: 'save' },
      });
    });

    it('a escolha do sheet chega ao executor pelo caminho da ROTA (#508)', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('reveal-share'));
      });
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/share-format',
        params: { portraitUrl: 'http://x/heroi.png', jobId: 'job-1', intent: 'share' },
      });

      await act(async () => {
        useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
      });

      await waitFor(() => expect(mockShareAsync).toHaveBeenCalled());
      expect(mockCaptureRef).toHaveBeenCalled();
      expect(useSheetReturnStore.getState().shareChoice).toBeNull();
    });

    it('navega pro plano personalizado ao tocar no CTA do plano (#41)', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('reveal-plan-cta'));
      });

      expect(mockRouterPush).toHaveBeenCalledWith('/plan');
    });

    it('deixa rating_submitted para a API autoritativa após o submit ter sucesso', async () => {
      const { getByTestId, rerender } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('rating-legal'));
      });
      await act(async () => {
        rerender(<CaptureRoute />);
      });

      expect(mockTrack).not.toHaveBeenCalledWith('rating_submitted', expect.anything());
    });

    it('👍 envia na hora, sem esperar toque num botão separado', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('rating-legal'));
      });

      expect(mockSubmit).toHaveBeenCalledWith('job-1', { expression: 'heroi', verdict: 'legal', tags: [] });
    });

    it('👎 só abre as tags — não envia até tocar no botão de enviar', async () => {
      const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('rating-ruim'));
      });

      expect(getByTestId('rating-tags')).toBeTruthy();
      expect(queryByTestId('rating-submit')).toBeTruthy();
      expect(mockSubmit).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.press(getByTestId('rating-tag-cor-errada'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('rating-submit'));
      });

      expect(mockSubmit).toHaveBeenCalledWith('job-1', {
        expression: 'heroi',
        verdict: 'ruim',
        tags: ['cor-errada'],
      });
    });

    describe('segunda tentativa guiada no likeness ruim (#342)', () => {
      async function reprovarLikeness(
        utils: Awaited<ReturnType<typeof render>>,
        tags: readonly string[] = [],
      ) {
        await act(async () => {
          fireEvent.press(utils.getByTestId('rating-ruim'));
        });
        for (const tag of tags) {
          await act(async () => {
            fireEvent.press(utils.getByTestId(`rating-tag-${tag}`));
          });
        }
        await act(async () => {
          fireEvent.press(utils.getByTestId('rating-submit'));
        });
      }

      it('o Nino assume o erro e oferece a 2ª tentativa na hora', async () => {
        const utils = await render(<CaptureRoute />);

        expect(utils.queryByTestId('guided-retry')).toBeNull();
        await reprovarLikeness(utils);

        expect(utils.getByTestId('guided-retry')).toBeTruthy();
        expect(
          utils.getByText('Essa não ficou boa mesmo, foi mal! Me deixa tentar outra vez?'),
        ).toBeTruthy();
        expect(utils.getByTestId('guided-retry-accept')).toBeTruthy();
        expect(utils.getByTestId('guided-retry-decline')).toBeTruthy();
      });

      it.each([
        ['focinho-diferente', 'Manda uma bem de pertinho do focinho, que eu acerto os detalhes.'],
        [
          'cor-errada',
          'Manda uma com luz do dia, sem sombra em cima dele, que a cor sai certinha.',
        ],
        ['raca-errada', 'Manda uma de corpo inteiro, de lado, que eu pego o jeitão dele.'],
        [
          'uncanny',
          'Manda uma de frente, com os olhos bem visíveis e nada tampando o rosto.',
        ],
      ])('a dica sai da tag marcada (%s), não é a mesma frase pra todo mundo', async (tag, dica) => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, [tag]);

        expect(utils.getByTestId(`guided-retry-hint`)).toBeTruthy();
        expect(utils.getByText(dica)).toBeTruthy();
      });

      it('sem tag marcada a dica ainda é acionável (frente, luz, focinho)', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils);

        expect(
          utils.getByText('Manda uma de frente, com boa luz e o focinho bem visível.'),
        ).toBeTruthy();
      });

      it('aceitar a 2ª tentativa volta pra captura (o balde de regeração é decidido no servidor)', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, ['cor-errada']);
        await act(async () => {
          fireEvent.press(utils.getByTestId('guided-retry-accept'));
        });

        expect(mockReset).toHaveBeenCalledTimes(1);
        expect(mockTrack).toHaveBeenCalledWith(
          'guided_retry_accepted',
          expect.objectContaining({ reason: 'likeness-light' }),
        );
      });

      it('"deixa assim" é caminho de primeira classe: some a oferta, volta o reveal, sem acusação pendurada', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, ['feio']);
        await act(async () => {
          fireEvent.press(utils.getByTestId('guided-retry-decline'));
        });

        expect(utils.queryByTestId('guided-retry')).toBeNull();
        expect(utils.getByTestId('guided-retry-declined')).toBeTruthy();
        expect(
          utils.getByText('Beleza, esse fica como está. Tô aqui se quiser tentar depois.'),
        ).toBeTruthy();
        expect(utils.getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(utils.getByTestId('reveal-share')).toBeTruthy();
        expect(utils.getByTestId('reveal-retake')).toBeTruthy();
        expect(mockRequestReview).not.toHaveBeenCalled();
      });

      it('o rating continua indo pro dataset nos DOIS caminhos (aceitar e recusar)', async () => {
        const aceitou = await render(<CaptureRoute />);
        await reprovarLikeness(aceitou, ['raca-errada']);
        expect(mockSubmit).toHaveBeenCalledWith('job-1', {
          expression: 'heroi',
          verdict: 'ruim',
          tags: ['raca-errada'],
        });
        await act(async () => {
          fireEvent.press(aceitou.getByTestId('guided-retry-accept'));
        });
        expect(mockSubmit).toHaveBeenCalledTimes(1);

        mockSubmit.mockClear();
        mockRatingState.submitted = false;
        useReviewPromptGateStore.getState().resetReviewPromptGate();

        const recusou = await render(<CaptureRoute />);
        await reprovarLikeness(recusou, ['uncanny']);
        await act(async () => {
          fireEvent.press(recusou.getByTestId('guided-retry-decline'));
        });
        expect(mockSubmit).toHaveBeenCalledWith('job-1', {
          expression: 'heroi',
          verdict: 'ruim',
          tags: ['uncanny'],
        });
      });

      it('a dica viaja com o usuário: a tela de captura mostra a MESMA orientação', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, ['cor-errada']);
        await act(async () => {
          fireEvent.press(utils.getByTestId('guided-retry-accept'));
        });

        mockGenerationState.status = 'idle';
        mockGenerationState.portraitUrl = null;
        await act(async () => {
          utils.rerender(<CaptureRoute />);
        });
        await acceptConsent(utils);

        expect(
          utils.getByText('Manda uma com luz do dia, sem sombra em cima dele, que a cor sai certinha.'),
        ).toBeTruthy();
        expect(utils.queryByText('Uma foto de frente, com luz, e eu cuido do resto ✨')).toBeNull();
      });

      it('nenhuma string crua do wire aparece no caminho da 2ª tentativa', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, ['cor-errada']);

        expect(JSON.stringify(utils.toJSON())).not.toMatch(
          /guard_|qc_|generation_failed|statusCode|ThrottlerException|\b429\b/,
        );
      });

      it('o 👍 não abre 2ª tentativa nenhuma e não tranca o review prompt', async () => {
        const utils = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(utils.getByTestId('rating-legal'));
        });

        expect(utils.queryByTestId('guided-retry')).toBeNull();
        expect(useReviewPromptGateStore.getState().blockedJobs.size).toBe(0);
      });

      it('👎 sem jobId não grava trava nenhuma nem abre o fluxo negativo', async () => {
        mockGenerationState.jobId = null;
        const utils = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(utils.getByTestId('rating-ruim'));
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.size).toBe(0);
        expect(utils.queryByTestId('rating-tags')).toBeNull();
      });

      describe('rating negativo que falha continua visível e recuperável', () => {
        function ratingSubmitFails() {
          mockSubmit.mockImplementation(async () => {
            mockRatingState.errorKey = classifyRatingDegradedState(429).bodyKey;
          });
        }

        it('a falha do envio sobrevive à abertura da 2ª tentativa, sem derrubar a oferta', async () => {
          ratingSubmitFails();
          const utils = await render(<CaptureRoute />);

          await reprovarLikeness(utils, ['cor-errada']);
          await act(async () => {
            utils.rerender(<CaptureRoute />);
          });

          expect(utils.getByTestId('rating-error')).toBeTruthy();
          expect(utils.getByTestId('rating-error-action')).toBeTruthy();
          expect(utils.getByTestId('guided-retry')).toBeTruthy();
        });

        it('o botão de reenvio manda o MESMO rating negativo de novo (com as tags marcadas)', async () => {
          ratingSubmitFails();
          const utils = await render(<CaptureRoute />);

          await reprovarLikeness(utils, ['cor-errada']);
          await act(async () => {
            utils.rerender(<CaptureRoute />);
          });
          mockSubmit.mockClear();

          await act(async () => {
            fireEvent.press(utils.getByTestId('rating-error-action'));
          });

          expect(mockSubmit).toHaveBeenCalledWith('job-1', {
            expression: 'heroi',
            verdict: 'ruim',
            tags: ['cor-errada'],
          });
        });

        it('o reenvio que dá certo apaga o aviso e registra o rating (a 2ª tentativa segue lá)', async () => {
          ratingSubmitFails();
          const utils = await render(<CaptureRoute />);

          await reprovarLikeness(utils, ['feio']);
          await act(async () => {
            utils.rerender(<CaptureRoute />);
          });
          expect(utils.getByTestId('rating-error')).toBeTruthy();

          mockSubmit.mockImplementation(async () => {
            mockRatingState.errorKey = null;
            mockRatingState.submitted = true;
          });
          await act(async () => {
            fireEvent.press(utils.getByTestId('rating-error-action'));
          });
          await act(async () => {
            utils.rerender(<CaptureRoute />);
          });

          expect(utils.queryByTestId('rating-error')).toBeNull();
          expect(utils.getByTestId('rating-enviado')).toBeTruthy();
          expect(utils.getByTestId('guided-retry')).toBeTruthy();
        });
      });
    });

    describe('review prompt só após gesto de satisfação (#343, spec-06 §9.4/§11.4)', () => {
      it('NÃO pede review nativo pelo reveal em si, sem nenhum gesto', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-image')).toBeTruthy();
        expect(getByTestId('rating-block')).toBeTruthy();
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        expect(mockStoreReviewAvailable).not.toHaveBeenCalled();
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
        expect(mockTrack).not.toHaveBeenCalledWith('store_review_prompted', expect.anything());
      });

      it('pede review nativo após rating positivo, disponível e ainda não pedido nesta instalação', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockRequestReview).toHaveBeenCalled());
        expect(mockMarkPromptedForReview).toHaveBeenCalled();
        expect(mockTrack).toHaveBeenCalledWith('store_review_prompted', {
          gesture: 'rating_positive',
          generation_job_id: 'job-1',
          anon_session_id: 'anon-session-test',
        });
      });

      it('pede review no toque do 👍 mesmo que o POST do rating não confirme', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });

        await waitFor(() => expect(mockRequestReview).toHaveBeenCalledTimes(1));
      });

      it('nunca pede duas vezes na mesma sessão (dois 👍 no mesmo reveal)', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });
        await waitFor(() => expect(mockRequestReview).toHaveBeenCalledTimes(1));

        mockRatingState.submitted = false;
        await act(async () => {
          rerender(<CaptureRoute />);
        });
        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });

        await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(2));
        expect(mockRequestReview).toHaveBeenCalledTimes(1);
      });

      it('NÃO pede review nativo depois de um rating negativo (a trava da #342)', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-ruim'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('rating-submit'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(mockStoreReviewAvailable).not.toHaveBeenCalled();
        expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
        expect(mockTrack).not.toHaveBeenCalledWith('store_review_prompted', expect.anything());
      });

      it('a trava vale já no toque do 👎, antes mesmo do envio do rating', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-ruim'));
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.get('job-1')).toBe(
          'negative-likeness',
        );
      });

      it('👎 por engano seguido de 👍 solta a trava — e o review volta a ser pedido', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-ruim'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.size).toBe(0);
        await waitFor(() => expect(mockRequestReview).toHaveBeenCalled());
      });

      it('reprovar o cartoon A não emudece o review do cartoon B (sem 👍 no meio pra soltar a trava)', async () => {
        useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-anterior');

        await render(<CaptureRoute />);
        await act(async () => {
          await requestReviewForGesture('shared', 'job-1');
        });

        await waitFor(() => expect(mockRequestReview).toHaveBeenCalled());
      });

      it('reprovar UM SEGUNDO cartoon trava o review dele também (a 2ª reprovação é o desfecho, não a borda)', async () => {
        useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-anterior');

        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-ruim'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('rating-submit'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });
        await act(async () => {
          await requestReviewForGesture('shared', 'job-1');
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.get('job-1')).toBe(
          'negative-likeness',
        );
        expect(mockRequestReview).not.toHaveBeenCalled();
        expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
      });

      it('corrigir o veredito de um cartoon não absolve o outro que segue reprovado', async () => {
        useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-anterior');

        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-ruim'));
        });
        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });

        const { blockedJobs } = useReviewPromptGateStore.getState();
        expect(blockedJobs.has('job-1')).toBe(false);
        expect(blockedJobs.get('job-anterior')).toBe('negative-likeness');
      });

      it('não pede review nativo quando expo-store-review não está disponível no aparelho', async () => {
        mockStoreReviewAvailable.mockResolvedValue(false);
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockStoreReviewAvailable).toHaveBeenCalled());
        expect(mockRequestReview).not.toHaveBeenCalled();
      });

      it('não pede review nativo quando já foi pedido nesta instalação', async () => {
        mockHasPromptedForReview.mockResolvedValue(true);
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('rating-legal'));
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockHasPromptedForReview).toHaveBeenCalled());
        expect(mockRequestReview).not.toHaveBeenCalled();
      });
    });

    describe('nome do pet pós-reveal (#341)', () => {
      it('pergunta o nome depois do reveal, e o signup ainda não apareceu', async () => {
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('pet-name-prompt')).toBeTruthy();
        expect(queryByTestId('signup-invite')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
      });

      it('o reveal funciona SEM nome: copy no fallback, sem placeholder cru', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        const subtitle = getByTestId('reveal-subtitle').props.children as string;
        expect(subtitle).toContain('seu pet');
        expect(subtitle).not.toMatch(/\{\{/);
        expect(getByTestId('reveal-plan-cta')).toBeTruthy();
      });

      it('responder o nome personaliza o pico emocional na hora', async () => {
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.changeText(getByTestId('pet-name-input'), 'Bidu');
        });
        await press(getByTestId('pet-name-submit'));
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        expect(getByTestId('reveal-subtitle').props.children).toContain('Bidu');
        expect(useOnboardingStore.getState().petName).toBe('Bidu');
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('pet_name_captured', {
            anon_session_id: 'anon-session-test',
          }),
        );
      });

      it('o campo nunca é gate: pular segue o funil sem nome e sem pendência', async () => {
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        await press(getByTestId('pet-name-skip'));

        expect(queryByTestId('pet-name-prompt')).toBeNull();
        expect(getByTestId('signup-invite')).toBeTruthy();
        expect(useOnboardingStore.getState().petName).toBe('');
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('pet_name_skipped', {
            anon_session_id: 'anon-session-test',
          }),
        );
      });

      it('a pergunta do nome não celebra o cartoon: ela divide a tela com o rating', async () => {
        const { getByTestId, getByText } = await render(<CaptureRoute />);

        const prompt = 'Me conta uma coisa: como o seu pet se chama?';
        expect(getByText(prompt)).toBeTruthy();

        await press(getByTestId('rating-ruim'));

        expect(getByTestId('pet-name-prompt')).toBeTruthy();
        expect(getByText(prompt)).toBeTruthy();
      });

      it('não pergunta o nome de novo a quem já tem sessão', async () => {
        mockAuthState.user = { id: 'user-1' };
        const { queryByTestId } = await render(<CaptureRoute />);

        expect(queryByTestId('pet-name-prompt')).toBeNull();
      });
    });

    describe('cerca: o corredor do reveal rola (#341)', () => {
      it('envolve o reveal num ScrollView, e o passo do nome vive dentro dele', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('capture-reveal-scroll')).toBeTruthy();
        expect(countNodes(getByTestId('capture-reveal-scroll'), 'TextInput')).toBe(1);
      });

      it('a entrada do funil NÃO rola: o rodapé colado depende de altura fixa', async () => {
        mockGenerationState.status = 'idle';
        mockGenerationState.portraitUrl = null;
        await acceptConsent();
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(queryByTestId('capture-reveal-scroll')).toBeNull();
        expect(getByTestId('capture-camera')).toBeTruthy();

        mockGenerationState.status = 'done';
        mockGenerationState.portraitUrl = 'http://x/heroi.png';
      });
    });

    describe('signup pós-reveal (#149), ancorado no nome (#341)', () => {
      async function answerName(utils: { getByTestId: (id: string) => unknown }, name: string | null) {
        if (name === null) {
          await press(utils.getByTestId('pet-name-skip'));
          return;
        }
        await act(async () => {
          fireEvent.changeText(utils.getByTestId('pet-name-input') as never, name);
        });
        await press(utils.getByTestId('pet-name-submit'));
      }

      it('mostra o CTA de signup depois do nome quando não há usuário logado', async () => {
        const utils = await render(<CaptureRoute />);
        await answerName(utils, 'Bidu');

        expect(utils.getByTestId('signup-cta')).toBeTruthy();
      });

      it('a copy do pedido de conta é sobre o pet, com o nome dele', async () => {
        const utils = await render(<CaptureRoute />);
        await answerName(utils, 'Bidu');

        const title = utils.getByTestId('signup-invite-title').props.children as string;
        const body = utils.getByTestId('signup-invite-body').props.children as string;

        expect(title).toContain('Bidu');
        expect(title).not.toMatch(/\{\{/);
        expect(body).toContain('Bidu');
        expect(body).toMatch(/carteira de vacina/);
        expect(body).toMatch(/já é seu de qualquer jeito, com ou sem conta/);
        expect(utils.getByTestId('reveal-share')).toBeTruthy();
        expect(utils.getByTestId('reveal-save')).toBeTruthy();
      });

      it('sem nome o pedido continua de pé, degradado no fallback', async () => {
        const utils = await render(<CaptureRoute />);
        await answerName(utils, null);

        const title = utils.getByTestId('signup-invite-title').props.children as string;
        expect(title).toContain('seu pet');
        expect(title).not.toMatch(/\{\{/);
      });

      it('a saída é visível e sair não penaliza nem tranca o cartoon', async () => {
        const utils = await render(<CaptureRoute />);
        await answerName(utils, 'Bidu');

        const decline = utils.getByTestId('signup-decline');
        expect(utils.getByText('Agora não')).toBeTruthy();

        await press(decline);

        expect(utils.queryByTestId('signup-invite')).toBeNull();
        expect(utils.queryByTestId('signup-cta')).toBeNull();
        expect(utils.getByTestId('capture-reveal')).toBeTruthy();
        expect(utils.getByTestId('reveal-share')).toBeTruthy();
        expect(utils.getByTestId('reveal-save')).toBeTruthy();
        expect(utils.queryByTestId('pet-seed-error')).toBeNull();
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('signup_declined', {
            anon_session_id: 'anon-session-test',
          }),
        );
      });

      it('não mostra o CTA quando já existe uma sessão autenticada', async () => {
        mockAuthState.user = { id: 'user-1' };
        const { queryByTestId } = await render(<CaptureRoute />);

        expect(queryByTestId('signup-cta')).toBeNull();
      });

      it('abre a rota formSheet ao tocar no CTA e dispara signup_prompted', async () => {
        const utils = await render(<CaptureRoute />);
        await answerName(utils, 'Bidu');

        await act(async () => {
          fireEvent.press(utils.getByTestId('signup-cta'));
        });

        expect(mockRouterPush).toHaveBeenCalledWith('/sign-up');
        expect(mockTrack).toHaveBeenCalledWith('signup_prompted', {
          has_pet_name: true,
          anon_session_id: 'anon-session-test',
        });
      });

      it('consome a conclusão do signup da rota e preserva seed + navegação', async () => {
        mockAuthState.user = { id: 'user-1' };
        const { rerender } = await render(<CaptureRoute />);

        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockSeed).toHaveBeenCalled());
        expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview');
      });

      it('semeia o pet com a espécie vinda da vision, e ela nunca é perguntada ao usuário', async () => {
        mockGenerationState.identity = {
          species: 'dog',
          breedGuess: 'vira-lata caramelo',
          baseColor: 'caramelo',
          coatLength: 'short',
          earType: 'floppy',
          faceShape: 'round',
          confidence: 0.91,
        };
        const utils = await render(<CaptureRoute />);

        expect(utils.queryByTestId('capture-species-dog')).toBeNull();
        expect(utils.queryByTestId('capture-species-cat')).toBeNull();

        await act(async () => {
          fireEvent.changeText(utils.getByTestId('pet-name-input'), 'Bidu');
        });
        await press(utils.getByTestId('pet-name-submit'));

        mockAuthState.user = { id: 'user-1' };
        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          utils.rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockSeed).toHaveBeenCalled());
        expect(seedStoreSnapshots[0]).toEqual({
          species: 'dog',
          petName: 'Bidu',
          hasVisionIdentity: true,
        });
        expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview');
        expect(utils.queryByTestId('pet-seed-error')).toBeNull();
        expect(mockTrack).not.toHaveBeenCalledWith('pet_seed_failed', expect.anything());
      });

      it('guarda a identidade inteira pro que vem depois do signup, sem inventar campo nulo', async () => {
        mockGenerationState.identity = {
          species: 'cat',
          breedGuess: null,
          baseColor: null,
          coatLength: null,
          earType: null,
          faceShape: null,
          confidence: 1,
        };
        await render(<CaptureRoute />);

        await waitFor(() => expect(useOnboardingStore.getState().visionIdentity).not.toBeNull());
        expect(useOnboardingStore.getState().visionIdentity).toEqual({
          species: 'cat',
          breedGuess: null,
          baseColor: null,
          coatLength: null,
          earType: null,
          faceShape: null,
          confidence: 1,
        });
        expect(useOnboardingStore.getState().species).toBe('cat');
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('vision_identity_received', {
            generation_job_id: 'job-1',
            species: 'cat',
            confidence: 1,
            has_breed_guess: false,
            has_base_color: false,
            has_coat_length: false,
            anon_session_id: 'anon-session-test',
          }),
        );
      });

      it('a 2ª geração invalida a identidade da 1ª antes de saber o que a vision viu', async () => {
        mockGenerationState.jobId = 'job-dog';
        mockGenerationState.identity = {
          species: 'dog',
          breedGuess: 'vira-lata caramelo',
          baseColor: 'caramelo',
          coatLength: 'short',
          earType: 'floppy',
          faceShape: 'round',
          confidence: 0.91,
        };
        const { rerender } = await render(<CaptureRoute />);

        await waitFor(() => expect(useOnboardingStore.getState().species).toBe('dog'));

        mockGenerationState.jobId = 'job-cat';
        mockGenerationState.identity = null;
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(useOnboardingStore.getState().visionIdentity).toBeNull());
        expect(useOnboardingStore.getState().species).toBeNull();
      });

      it('sem identidade da vision o store fica intacto, sem espécie chutada', async () => {
        mockGenerationState.identity = null;
        await render(<CaptureRoute />);

        expect(useOnboardingStore.getState().visionIdentity).toBeNull();
        expect(useOnboardingStore.getState().species).toBeNull();
        expect(mockTrack).not.toHaveBeenCalledWith('vision_identity_received', expect.anything());
      });

      it('pular o nome cria o pet do mesmo jeito e leva pra entrevista, igual a quem respondeu', async () => {
        mockGenerationState.identity = {
          species: 'dog',
          breedGuess: null,
          baseColor: null,
          coatLength: null,
          earType: null,
          faceShape: null,
          confidence: 0.91,
        };
        const utils = await render(<CaptureRoute />);

        await press(utils.getByTestId('pet-name-skip'));

        mockAuthState.user = { id: 'user-1' };
        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          utils.rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockSeed).toHaveBeenCalled());
        expect(seedStoreSnapshots[0]).toEqual({
          species: 'dog',
          petName: '',
          hasVisionIdentity: true,
        });
        await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview'));
        expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
        expect(utils.queryByTestId('pet-seed-error')).toBeNull();
        expect(mockTrack).not.toHaveBeenCalledWith('pet_seed_failed', expect.anything());
      });

      it('mostra erro, não navega automaticamente e oferece saída quando faltam dados do pet', async () => {
        mockAuthState.user = { id: 'user-1' };
        mockSeed.mockRejectedValueOnce(
          Object.assign(new Error('missing onboarding species'), { code: 'missing_species' }),
        );
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(getByTestId('pet-seed-error')).toBeTruthy());
        expect(mockRouterReplace).not.toHaveBeenCalled();
        expect(mockTrack).toHaveBeenCalledWith('pet_seed_failed', {
          reason: 'missing_species',
          anon_session_id: 'anon-session-test',
        });

        fireEvent.press(getByTestId('pet-seed-create-profile'));

        expect(mockRouterReplace).toHaveBeenCalledWith('/pet-profile');
        await waitFor(() =>
          expect(mockTrack).toHaveBeenCalledWith('pet_seed_recovery_selected', {
            anon_session_id: 'anon-session-test',
          }),
        );
      });

      it('sessão cai antes do recovery (unauthenticated): NÃO despeja no pet-profile, segue o destino do anônimo', async () => {
        mockAuthState.user = { id: 'user-1' };
        mockSeed.mockRejectedValueOnce(
          Object.assign(new Error('session dropped'), { code: 'unauthenticated' }),
        );
        const { getByTestId, rerender } = await render(<CaptureRoute />);

        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(getByTestId('pet-seed-error')).toBeTruthy());
        expect(mockTrack).toHaveBeenCalledWith('pet_seed_failed', {
          reason: 'unauthenticated',
          anon_session_id: 'anon-session-test',
        });

        mockAuthState.user = null;
        mockAnonReturnState.destination = '/anon-home';
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        fireEvent.press(getByTestId('pet-seed-create-profile'));

        expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
        expect(mockRouterReplace).toHaveBeenCalledWith('/anon-home');
      });

      describe('reclaim da sessão anônima (#522, contrato §6.2)', () => {
        async function completeSignUpFlow(utils: { rerender: (node: ReactElement) => void }) {
          await act(async () => {
            useSheetReturnStore.getState().completeSignUp();
          });
          await act(async () => {
            utils.rerender(<CaptureRoute />);
          });
        }

        it('chama /onboarding/signup-mini-set com o anonSessionId, DEPOIS do seed', async () => {
          mockAuthState.user = { id: 'user-1' };
          const utils = await render(<CaptureRoute />);

          await completeSignUpFlow(utils);

          await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
          const [path, token, init] = mockApiRequest.mock.calls[0] as [
            string,
            string,
            { method: string; body: string },
          ];
          expect(path).toBe('/onboarding/signup-mini-set');
          expect(token).toBe('mock-token');
          expect(init.method).toBe('POST');
          expect(JSON.parse(init.body)).toEqual({ anonSessionId: 'anon-session-test' });
          expect(mockApiRequest.mock.invocationCallOrder[0]).toBeGreaterThan(
            mockSeed.mock.invocationCallOrder[0],
          );
        });

        it('o seed falho NÃO cancela o reclaim — geração sem dono é o defeito pior', async () => {
          mockAuthState.user = { id: 'user-1' };
          mockSeed.mockRejectedValueOnce(
            Object.assign(new Error('missing onboarding species'), { code: 'missing_species' }),
          );
          const utils = await render(<CaptureRoute />);

          await completeSignUpFlow(utils);

          await waitFor(() => expect(utils.getByTestId('pet-seed-error')).toBeTruthy());
          await waitFor(() =>
            expect(mockApiRequest).toHaveBeenCalledWith(
              '/onboarding/signup-mini-set',
              expect.any(String),
              expect.anything(),
            ),
          );
          expect(mockRouterReplace).not.toHaveBeenCalledWith('/nino-interview');
        });

        it('não leva o tutor embora antes de o reclaim voltar — é ele que adota o retrato', async () => {
          mockAuthState.user = { id: 'user-1' };
          let releaseReclaim: () => void = () => {};
          mockApiRequest.mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                releaseReclaim = () =>
                  resolve({ enqueued: 0, alreadyEvaluated: false, reclaimed: 1 });
              }),
          );
          const utils = await render(<CaptureRoute />);

          await completeSignUpFlow(utils);

          await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
          expect(mockRouterReplace).not.toHaveBeenCalledWith('/nino-interview');

          await act(async () => {
            releaseReclaim();
          });

          await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview'));
        });

        it(
          'rede pendurada no reclaim não prende o tutor no reveal',
          async () => {
            mockAuthState.user = { id: 'user-1' };
            mockApiRequest.mockImplementationOnce(() => new Promise(() => {}));
            jest.useFakeTimers();
            try {
              const utils = await render(<CaptureRoute />);

              await completeSignUpFlow(utils);

              await waitFor(
                () => expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview'),
                { timeout: 10_000, interval: 2_500 },
              );
            } finally {
              jest.useRealTimers();
            }
          },
          20_000,
        );

        it('invalida o perfil depois do reclaim, senão o retrato só aparece no próximo boot', async () => {
          mockAuthState.user = { id: 'user-1' };
          const invalidate = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
          try {
            const utils = await render(<CaptureRoute />);

            await completeSignUpFlow(utils);

            await waitFor(() => expect(invalidate).toHaveBeenCalled());
            expect(invalidate).toHaveBeenCalledWith({ queryKey: petProfileKeys.all() });
            expect(invalidate.mock.invocationCallOrder[0]).toBeGreaterThan(
              mockApiRequest.mock.invocationCallOrder[0],
            );
          } finally {
            invalidate.mockRestore();
          }
        });
      });
    });

    describe('coreografia do reveal — carregamento/erro da imagem (spec-01, #231)', () => {
      afterEach(() => {
        mockImageBehavior.mode = 'load';
      });

      it('a caixa de recuperação tem a altura do conteúdo, não um número mágico (#384)', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        const recovery = getByTestId('reveal-recovery-surface');

        expect(within(recovery).queryByTestId('reveal-retry')).not.toBeNull();
        expect(within(recovery).queryByTestId('reveal-retake')).not.toBeNull();

        for (const node of [recovery, within(recovery).getByTestId('reveal-retry')]) {
          const style = StyleSheet.flatten(node.props.style);
          expect(style?.height).toBeUndefined();
          expect(style?.minHeight).toBeUndefined();
          expect(node.props.className ?? '').not.toMatch(/\b(min-)?h-\[/);
        }

        expect(recovery.props.className).toContain('gap-3');
      });



      it('mostra o shimmer e não mostra o painel de ações enquanto a imagem carrega', async () => {
        mockImageBehavior.mode = 'pending';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-shimmer')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
      });

      it('esconde o shimmer e mostra o painel de ações quando a imagem termina de carregar', async () => {
        const { queryByTestId, getByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(queryByTestId('reveal-shimmer')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
        expect(getByTestId('reveal-nino-peek')).toBeTruthy();
        expect(getByTestId('rating-block')).toBeTruthy();
        expect(getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(getByTestId('reveal-title')).toBeTruthy();
        expect(getByTestId('reveal-subtitle')).toBeTruthy();
      });

      it('trata falha como contratempo dedicado, com rosto, copy acionável e CTA de recuperação colorido', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());
        expect(getByTestId('nino-guide')).toBeTruthy();
        expect(getByTestId('nino-guide-mascot', { includeHiddenElements: true })).toBeTruthy();
        expect(getByText('Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?')).toBeTruthy();
        expect(getByTestId('reveal-retry')).toBeTruthy();
        expect(within(getByTestId('reveal-retry')).getByTestId('button-gradient')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        expect(getByTestId('reveal-retake')).toBeTruthy();
      });

      it('retry volta a tentar carregar a imagem', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        mockImageBehavior.mode = 'load';
        await act(async () => {
          fireEvent.press(getByTestId('reveal-retry'));
        });

        await waitFor(() => expect(queryByTestId('reveal-image-error')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
      });
    });

    describe('Refazer foto (spec-01 §2/§4)', () => {
      it('chama reset() do useGeneration ao tocar em "Refazer foto"', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('reveal-retake'));
        });

        expect(mockReset).toHaveBeenCalled();
      });
    });

    describe('coreografia do reveal — carregamento/erro da imagem (spec-01, #231)', () => {
      afterEach(() => {
        mockImageBehavior.mode = 'load';
      });

      it('mostra o shimmer e não mostra o painel de ações enquanto a imagem carrega', async () => {
        mockImageBehavior.mode = 'pending';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-shimmer')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
      });

      it('esconde o shimmer e mostra o painel de ações quando a imagem termina de carregar', async () => {
        const { queryByTestId, getByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(queryByTestId('reveal-shimmer')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
        expect(getByTestId('reveal-nino-peek')).toBeTruthy();
        expect(getByTestId('rating-block')).toBeTruthy();
        expect(getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(getByTestId('reveal-title')).toBeTruthy();
        expect(getByTestId('reveal-subtitle')).toBeTruthy();
      });

      it('trata falha como contratempo dedicado, com rosto, copy acionável e CTA de recuperação colorido', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());
        expect(getByTestId('nino-guide')).toBeTruthy();
        expect(getByTestId('nino-guide-mascot', { includeHiddenElements: true })).toBeTruthy();
        expect(getByText('Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?')).toBeTruthy();
        expect(getByTestId('reveal-retry')).toBeTruthy();
        expect(within(getByTestId('reveal-retry')).getByTestId('button-gradient')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        expect(getByTestId('reveal-retake')).toBeTruthy();
      });

      it('retry volta a tentar carregar a imagem', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        mockImageBehavior.mode = 'load';
        await act(async () => {
          fireEvent.press(getByTestId('reveal-retry'));
        });

        await waitFor(() => expect(queryByTestId('reveal-image-error')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
      });
    });

    describe('Refazer foto (spec-01 §2/§4)', () => {
      it('chama reset() do useGeneration ao tocar em "Refazer foto"', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('reveal-retake'));
        });

        expect(mockReset).toHaveBeenCalled();
      });
    });

    describe('coreografia do reveal — carregamento/erro da imagem (spec-01, #231)', () => {
      afterEach(() => {
        mockImageBehavior.mode = 'load';
      });

      it('mostra o shimmer e não mostra o painel de ações enquanto a imagem carrega', async () => {
        mockImageBehavior.mode = 'pending';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-shimmer')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
      });

      it('esconde o shimmer e mostra o painel de ações quando a imagem termina de carregar', async () => {
        const { queryByTestId, getByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(queryByTestId('reveal-shimmer')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
        expect(getByTestId('reveal-nino-peek')).toBeTruthy();
        expect(getByTestId('rating-block')).toBeTruthy();
        expect(getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(getByTestId('reveal-title')).toBeTruthy();
        expect(getByTestId('reveal-subtitle')).toBeTruthy();
      });

      it('trata falha como contratempo dedicado, com rosto, copy acionável e CTA de recuperação colorido', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());
        expect(getByTestId('nino-guide')).toBeTruthy();
        expect(getByTestId('nino-guide-mascot', { includeHiddenElements: true })).toBeTruthy();
        expect(getByText('Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?')).toBeTruthy();
        expect(getByTestId('reveal-retry')).toBeTruthy();
        expect(within(getByTestId('reveal-retry')).getByTestId('button-gradient')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        expect(getByTestId('reveal-retake')).toBeTruthy();
      });

      it('retry volta a tentar carregar a imagem', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        mockImageBehavior.mode = 'load';
        await act(async () => {
          fireEvent.press(getByTestId('reveal-retry'));
        });

        await waitFor(() => expect(queryByTestId('reveal-image-error')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
      });
    });

    describe('Refazer foto (spec-01 §2/§4)', () => {
      it('chama reset() do useGeneration ao tocar em "Refazer foto"', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('reveal-retake'));
        });

        expect(mockReset).toHaveBeenCalled();
      });
    });

    describe('coreografia do reveal — carregamento/erro da imagem (spec-01, #231)', () => {
      afterEach(() => {
        mockImageBehavior.mode = 'load';
      });

      it('mostra o shimmer e não mostra o painel de ações enquanto a imagem carrega', async () => {
        mockImageBehavior.mode = 'pending';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-shimmer')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
      });

      it('esconde o shimmer e mostra o painel de ações quando a imagem termina de carregar', async () => {
        const { queryByTestId, getByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(queryByTestId('reveal-shimmer')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
        expect(getByTestId('reveal-nino-peek')).toBeTruthy();
        expect(getByTestId('rating-block')).toBeTruthy();
        expect(getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(getByTestId('reveal-title')).toBeTruthy();
        expect(getByTestId('reveal-subtitle')).toBeTruthy();
      });

      it('trata falha como contratempo dedicado, com rosto, copy acionável e CTA de recuperação colorido', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());
        expect(getByTestId('nino-guide')).toBeTruthy();
        expect(getByTestId('nino-guide-mascot', { includeHiddenElements: true })).toBeTruthy();
        expect(getByText('Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?')).toBeTruthy();
        expect(getByTestId('reveal-retry')).toBeTruthy();
        expect(within(getByTestId('reveal-retry')).getByTestId('button-gradient')).toBeTruthy();
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        expect(getByTestId('reveal-retake')).toBeTruthy();
      });

      it('retry volta a tentar carregar a imagem', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        mockImageBehavior.mode = 'load';
        await act(async () => {
          fireEvent.press(getByTestId('reveal-retry'));
        });

        await waitFor(() => expect(queryByTestId('reveal-image-error')).toBeNull());
        expect(getByTestId('reveal-actions-panel')).toBeTruthy();
      });
    });

    describe('Refazer foto (spec-01 §2/§4)', () => {
      it('chama reset() do useGeneration ao tocar em "Refazer foto"', async () => {
        const { getByTestId } = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(getByTestId('reveal-retake'));
        });

        expect(mockReset).toHaveBeenCalled();
      });
    });
  });

  describe('estado done com set (#114, portraits setado)', () => {
    beforeEach(() => {
      mockTrack.mockClear();
      mockSubmit.mockClear();
      mockSubmit.mockImplementation(ratingSubmitSucceeds);
      mockRatingState.submitted = false;
      mockRatingState.errorKey = null;
      mockSubmitSetRating.mockClear();
      mockSetRatingState.submitted = false;
      mockSetRatingState.errorKey = null;
      mockGenerationState.status = 'done';
      mockGenerationState.portraitUrl = 'http://x/heroi.png';
      mockGenerationState.portraits = [
        { expression: 'heroi', url: 'http://x/heroi.png' },
        { expression: 'feliz', url: 'http://x/feliz.png' },
      ];
    });

    describe('cerca: set-rating falhando no grid não vaza vocabulário do wire (#344)', () => {
      const RAW_WIRE =
        /statusCode|ThrottlerException|Too Many Requests|quota_exhausted|guard_|generation_failed|\b429\b|falhou \(/;

      it.each([429, 500, null])(
        'falha %s do set-rating e da tile vira copy traduzida, nunca o texto cru',
        async (status) => {
          const bodyKey = classifyRatingDegradedState(status).bodyKey;
          mockSetRatingState.errorKey = bodyKey;
          mockRatingState.errorKey = bodyKey;

          const { getByTestId, toJSON } = await render(<CaptureRoute />);

          const rendered = JSON.stringify(toJSON());
          expect(getByTestId('set-rating-error')).toBeTruthy();
          expect(getByTestId('set-tile-error-heroi')).toBeTruthy();
          expect(rendered).not.toMatch(RAW_WIRE);
          expect(rendered).not.toMatch(/rating\.error\.|generation\.error\./);
        },
      );
    });

    it('renderiza o grid com uma tile por expressão e o bloco de rating nível-set, não o bloco single', async () => {
      const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('set-grid')).toBeTruthy();
      expect(getByTestId('set-tile-heroi')).toBeTruthy();
      expect(getByTestId('set-tile-feliz')).toBeTruthy();
      expect(getByTestId('set-rating-sim')).toBeTruthy();
      expect(getByTestId('set-rating-nao')).toBeTruthy();
      expect(queryByTestId('capture-reveal')).toBeNull();
    });

    it('deixa set_rating_submitted para a API autoritativa após confirmar "mesmo pet"', async () => {
      const { getByTestId, rerender } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('set-rating-sim'));
      });
      await act(async () => {
        rerender(<CaptureRoute />);
      });

      expect(mockSubmitSetRating).toHaveBeenCalledWith('job-1', true);
      expect(mockTrack).not.toHaveBeenCalledWith('set_rating_submitted', expect.anything());
    });

    it('permite avaliar uma tile individual e deixa o evento autoritativo para a API', async () => {
      const { getByTestId, rerender } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('set-tile-legal-feliz'));
      });
      await act(async () => {
        fireEvent.press(getByTestId('set-tile-submit-feliz'));
      });
      await act(async () => {
        rerender(<CaptureRoute />);
      });

      expect(mockSubmit).toHaveBeenCalledWith('job-1', { expression: 'feliz', verdict: 'legal', tags: [] });
      expect(mockTrack).not.toHaveBeenCalledWith('rating_submitted', expect.anything());
    });
  });

  describe('cerca: zero teclado antes do valor (#341, spec-06 §9.3/§13)', () => {
    beforeEach(() => {
      mockGenerationState.portraitUrl = null;
      mockGenerationState.portraits = null;
      mockGenerationState.identity = null;
      mockGenerationState.error = null;
      mockAuthState.user = null;
      useOnboardingStore.getState().reset();
    });

    afterEach(() => {
      mockGenerationState.status = 'idle';
    });

    it.each(['queued', 'processing'] as const)(
      'não existe nenhum TextInput na espera (status=%s)',
      async (status) => {
        mockGenerationState.status = status;
        await acceptConsent();
        const { toJSON, getByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('capture-generating')).toBeTruthy();
        expect(countNodes(toJSON(), 'TextInput')).toBe(0);
      },
    );

    it('nem antes da câmera: a entrada do funil não abre com teclado', async () => {
      mockGenerationState.status = 'idle';
      await acceptConsent();
      const { toJSON, getByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('capture-camera')).toBeTruthy();
      expect(countNodes(toJSON(), 'TextInput')).toBe(0);
    });

    it('o teclado só nasce depois do reveal, e some quando o nome é resolvido', async () => {
      mockGenerationState.status = 'done';
      mockGenerationState.portraitUrl = 'http://x/heroi.png';
      const utils = await render(<CaptureRoute />);

      expect(countNodes(utils.toJSON(), 'TextInput')).toBe(1);

      await press(utils.getByTestId('pet-name-skip'));

      expect(countNodes(utils.toJSON(), 'TextInput')).toBe(0);
    });
  });

  describe('saída da captura (#371)', () => {
    beforeEach(() => {
      mockRouterReplace.mockClear();
      mockRouterBack.mockClear();
      mockTrack.mockClear();
      mockCanGoBack.value = false;
      mockAuthState.user = null;
      mockAnonReturnState.destination = '/onboarding';
      mockResolveDestination.mockClear();
      mockResolveDestination.mockResolvedValue('/onboarding');
      mockGenerationState.status = 'idle';
      mockGenerationState.portraitUrl = null;
      mockGenerationState.error = null;
    });

    it('sem pilha, o anônimo sai para a casa anônima, com replace', async () => {
      mockResolveDestination.mockResolvedValue('/anon-home');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith({
        pathname: '/anon-home',
        params: { skipResume: '1' },
      });
      expect(mockRouterBack).not.toHaveBeenCalled();
      expect(mockRouterPush).not.toHaveBeenCalled();
    });

    it('nunca sai da captura PARA a captura — o laço direto vira welcome', async () => {
      mockResolveDestination.mockResolvedValue('/capture');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith('/onboarding');
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/capture');
    });

    it('avisa a casa que esta chegada é saída, senão ela devolve o tutor pra captura', async () => {
      mockResolveDestination.mockResolvedValue('/anon-home');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      const [destination] = mockRouterReplace.mock.calls.at(-1) as [
        { pathname: string; params?: Record<string, string> },
      ];
      expect(destination.params?.skipResume).toBe('1');
    });

    it('lê o disco no TOQUE, não na montagem — cartoon que nasceu no meio da sessão conta', async () => {
      mockResolveDestination.mockResolvedValue('/onboarding');
      const { getByTestId } = await render(<CaptureRoute />);

      mockResolveDestination.mockResolvedValue('/anon-home');
      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith({
        pathname: '/anon-home',
        params: { skipResume: '1' },
      });
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/onboarding');
    });

    it('com pilha, volta de onde veio em vez de inventar destino', async () => {
      mockCanGoBack.value = true;
      mockResolveDestination.mockResolvedValue('/anon-home');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterBack).toHaveBeenCalled();
      expect(mockRouterReplace).not.toHaveBeenCalled();
      expect(mockResolveDestination).not.toHaveBeenCalled();
    });

    it('autenticado sem pilha vai para o portão, não para o perfil nem para o funil (#375)', async () => {
      mockAuthState.user = { id: 'user-1' };
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith('/');
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
    });

    it('some no reveal, onde o cartoon já existe e há saídas próprias', async () => {
      mockGenerationState.status = 'done';
      mockGenerationState.portraitUrl = 'http://x/heroi.png';
      const { queryByTestId } = await render(<CaptureRoute />);

      expect(queryByTestId('capture-exit')).toBeNull();
    });

    it('fica de pé durante a geração — abandonar é seguro, o job é retomado calado', async () => {
      mockGenerationState.status = 'processing';
      mockGenerationState.portraitUrl = null;
      const { getByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('capture-exit')).toBeTruthy();
    });

    it('existe também na parede de cota, onde o único outro botão aponta pra dentro', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'enqueue',
        status: 429,
        requestId: null,
        message: 'ThrottlerException: Too Many Requests',
        tooManyRequests: {
          kind: 'quota',
          body: {
            statusCode: 429,
            error: 'Too Many Requests',
            code: 'generation_acquisition_quota_exhausted',
            bucket: 'acquisition',
            limit: 15,
            requestId: 'req-quota',
          },
        },
      });

      const { getByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('generation-error-state-quota-acquisition')).toBeTruthy();
      expect(getByTestId('capture-exit')).toBeTruthy();
    });
  });

  describe('layout do cabeçalho: saída à esquerda, título centralizado (#569)', () => {
    it('caminho normal: exit e título dividem UM container de linha, exit primeiro, título flex-1/centralizado', async () => {
      mockGenerationState.status = 'idle';
      mockGenerationState.portraitUrl = null;
      mockGenerationState.portraits = null;
      mockGenerationState.error = null;
      await acceptConsent();

      const { toJSON } = await render(<CaptureRoute />);
      const tree = toJSON();

      const header = findNode(tree, 'capture-header');
      expect(header).not.toBeNull();
      expect(String(header?.props?.className ?? '')).toContain('flex-row');

      const idsInHeader = orderedTestIds(header);
      expect(idsInHeader.indexOf('capture-exit')).toBeGreaterThanOrEqual(0);
      expect(idsInHeader.indexOf('capture-title')).toBeGreaterThan(idsInHeader.indexOf('capture-exit'));

      const title = findNode(header, 'capture-title');
      const titleClassName = String(title?.props?.className ?? '');
      expect(titleClassName).toContain('flex-1');
      expect(titleClassName).toContain('text-center');
    });

    it('caminho degradado (parede de cota): mesmo contrato de cabeçalho compartilhado, não uma cópia divergente', async () => {
      mockGenerationState.status = 'failed';
      mockGenerationState.error = failure({
        stage: 'enqueue',
        status: 429,
        requestId: null,
        message: 'ThrottlerException: Too Many Requests',
        tooManyRequests: {
          kind: 'quota',
          body: {
            statusCode: 429,
            error: 'Too Many Requests',
            code: 'generation_acquisition_quota_exhausted',
            bucket: 'acquisition',
            limit: 15,
            requestId: 'req-quota',
          },
        },
      });

      const { toJSON } = await render(<CaptureRoute />);
      const tree = toJSON();

      const header = findNode(tree, 'capture-header');
      expect(header).not.toBeNull();

      const idsInHeader = orderedTestIds(header);
      expect(idsInHeader.indexOf('capture-title')).toBeGreaterThan(idsInHeader.indexOf('capture-exit'));

      const title = findNode(header, 'capture-title');
      expect(String(title?.props?.className ?? '')).toContain('text-center');
    });
  });
});

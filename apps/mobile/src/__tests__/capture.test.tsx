import type { GenerationPetIdentity } from '@nino/shared';
import type { ReactElement, ReactNode } from 'react';

import {
  classifyRatingDegradedState,
  GENERATION_ERROR_PRESENTATIONS,
  type GenerationFailure,
} from '@/lib/generationErrors';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// @sentry/react-native publica ESM puro — o transform padrão do Jest não parseia (mesmo padrão
// de mock do error-boundary.test.tsx, #277).
const mockCaptureMessage = jest.fn();
jest.mock('@sentry/react-native', () => ({
  captureMessage: (...args: unknown[]) => mockCaptureMessage(...args),
  captureException: jest.fn(),
  init: jest.fn(),
}));

// BottomSheet (#149) usa reanimated + react-native-gesture-handler pra animar entrada/saída —
// sua própria animação não é o que este arquivo testa, e a corrida entre esse efeito e o
// submit assíncrono do SignUpSheet gera "overlapping act() calls" que corrompe testes
// seguintes no mesmo arquivo. Mock plano (visible ? children : null); resto do barrel é real.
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

// expo-camera (#6): CameraView mockado como componente que expõe takePictureAsync via ref
// (useImperativeHandle, mesmo padrão real do componente nativo) e chama onCameraReady() ao
// montar — sem isso o botão de obturador fica disabled (cameraReady=false) pra sempre em teste.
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

// expo-image (#231): a imagem do reveal só "revela" (pop-in/confete/sparkles/tracking) no onLoad
// real — sem simular isso, imageState nunca sai de 'loading' em teste (o driver nativo é
// mockado, onLoad nunca dispara sozinho). Auto-dispara onLoad ao montar, mesmo padrão do
// onCameraReady acima — os poucos testes que precisam do estado 'loading'/'error' sobrescrevem
// `mockImageBehavior.mode`.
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
    // #387: o mock encaminha `source` e `style`. Antes ele devolvia só o testID, e isso APAGAVA
    // a dependência junto com o defeito (docs/agents/cercas-de-teste.md): "existe uma imagem
    // aqui" é tudo que dava para afirmar, então trocar `preocupado` por `triste` — que a
    // spec-10 §2 proíbe em superfície de sistema — ou encolher o sticker abaixo do piso de 24pt
    // passariam verdes. Encaminhar é aditivo: nenhum teste existente lê essas props.
    return <View testID={props.testID as string} source={props.source} style={props.style} />;
  };
  return { Image };
});

// Estado mutável entre testes: idle (sem portraitUrl, mostra câmera/galeria) vs done
// (portraitUrl setado, mostra reveal + rating) vs done-set (#114, portraits setado, mostra
// grid + rating nível-set) — ver beforeEach de cada describe.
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
  // #341: a identidade da vision devolvida pelo poll (contrato §2). Tudo-ou-nada: ou o objeto
  // inteiro, ou `null`. As regras do próprio campo têm teste de hook em
  // useGeneration.identity.test.ts; aqui interessa o que a ROTA faz com ele.
  identity: GenerationPetIdentity | null;
  // Mutável por duas razões que chegaram juntas, e ambas dependem de um SEGUNDO job de verdade.
  // Revisão do PR #424 (#342): a trava do review prompt é POR JOB, e provar isso exige um segundo
  // cartoon com id próprio ("o cartoon B"); com o id fixo nenhum teste distinguia escopo por job
  // de trava de sessão. Revisão do PR #427 (#341): é a troca de jobId — não a remontagem da rota —
  // que invalida a identidade da vision do pet anterior; com o id fixo, o teste dessa invalidação
  // passaria mesmo com a guarda errada.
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

// #344: GenerationFailure ganhou os campos dos DOIS 429 (`tooManyRequests`, `retryAfterSeconds`) e
// do job (`jobErrorCode`, `jobStage`). O helper mantém os cenários antigos legíveis e obriga os
// novos a declararem só o que os diferencia.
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
    // #339: reata o poll de um job já enfileirado ao reabrir o app. No-op aqui — a retomada tem
    // cobertura própria em retomadaCalada.test.tsx.
    resume: mockResumeGeneration,
  }),
}));

const mockTrack = jest.fn();
// trackWithSession real (lib/analytics.ts) resolve getAnonSessionId antes de chamar track —
// replicamos esse comportamento aqui com o mesmo anonSessionId fixo usado pelo mock de
// @/lib/anonSession, mantendo a propriedade analítica canônica em snake_case.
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

// #522: a REDE, e só ela. `reclaimAnonymousSession` roda de VERDADE nas cercas do reclaim — é ele
// que sabe a rota e o corpo, e mockar a função apagaria justamente o que se quer provar (que a
// chamada existe, que vai para `/onboarding/signup-mini-set` e que leva o anonSessionId). É a
// lição de `docs/agents/cercas-de-teste.md`: mock que apaga a dependência apaga o defeito junto.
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

// FloatingSurface (#5, nota design-liquid-glass-nino-g): API indisponível força o fallback
// blur/sólido — o teste de árvore glass/blur/sólido fica em FloatingSurface.test.tsx, aqui só
// precisamos que o painel renderize sem exigir mock de AccessibilityInfo.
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

// #344 (cerca mecânica): o corredor degradado NÃO pode gastar o tiro único da permissão de push
// (ADR 0002 / spec-06 §10.3) — o iOS dá uma chance só, e ela é do 1º lembrete de saúde. Os espiões
// abaixo reprovam o teste se qualquer caminho de erro tocar na API de notificação.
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

// #508: `SingleReveal` passou a segurar os `ShareCard` (execução de compartilhar/salvar, ver
// `useShareCorridorExecutor`) fora da tela, pelo tempo de vida inteiro do reveal — não só quando
// o sheet `/share-format` está aberto. Estes três módulos nativos entram no import estático da
// tela por causa disso, mesmo quando o teste não aperta share/save; sem mock aqui o import de
// `expo-media-library` estoura ("Super expression must either be null or a function") fora de um
// device de verdade. O comportamento de compartilhar/salvar em si (formato certo, sem sessão) é
// coberto por `shareCorridorAnonimo.test.tsx`; a SEQUÊNCIA de navegação até ele — a rota real
// recebendo a escolha e entregando ao `SingleReveal` — é a cerca logo abaixo de "estado done"
// (#508, retomada).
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

// Store review (#7): mockado como expo-sharing acima — isAvailableAsync/requestReview
// controláveis por teste, sem tocar a API nativa de review do SO.
const mockStoreReviewAvailable = jest.fn(async (..._args: unknown[]) => true);
const mockRequestReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-store-review', () => ({
  isAvailableAsync: (...args: unknown[]) => mockStoreReviewAvailable(...args),
  requestReview: (...args: unknown[]) => mockRequestReview(...args),
}));

// Flag "uma vez por instalação" (#7) mockada isolada de AsyncStorage — reviewPrompt.test.ts já
// cobre a persistência real; aqui só precisamos controlar hasPromptedForReview por teste.
const mockHasPromptedForReview = jest.fn(async (..._args: unknown[]) => false);
const mockMarkPromptedForReview = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/reviewPrompt', () => ({
  hasPromptedForReview: (...args: unknown[]) => mockHasPromptedForReview(...args),
  markPromptedForReview: (...args: unknown[]) => mockMarkPromptedForReview(...args),
}));

// Warm-up antes de toda permissão (#17) — mesmo padrão do reviewPrompt acima: mocka só a flag
// "já visto" (não o hook usePermissionWarmUp, que roda de verdade nos testes). Default `true`
// (já visto) pra não quebrar os testes de câmera/galeria que não são sobre o warm-up em si —
// os testes do próprio warm-up sobrescrevem pra `false` no describe deles.
const mockHasSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => true);
const mockMarkSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/permissionWarmUp', () => ({
  hasSeenPermissionWarmUp: (...args: unknown[]) => mockHasSeenPermissionWarmUp(...args),
  markSeenPermissionWarmUp: (...args: unknown[]) => mockMarkSeenPermissionWarmUp(...args),
}));

const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();
// #369: a captura passou a ler `petId` da rota (a porta do Perfil). O default é o funil — sem
// parâmetro nenhum —, que é como TODOS os testes deste arquivo entram nela.
const mockLocalSearchParams: { petId?: string | string[] } = {};
// #371: a saída da captura pergunta se existe pilha antes de decidir como sair. O default é o
// funil — chegou por `replace`, então NÃO há para onde voltar, que é o pior caso e o que a issue
// existe para consertar.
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
  // #508 (retomada): é a ROTA (`CaptureRoute`, aqui embaixo) quem consome
  // `useSheetReturnStore.shareChoice` por FOCO — não mais `SingleReveal` (componente aninhado, ver
  // o comentário em `capture.tsx`). `useFocusEffect` real exige um navegador montado; o stub roda o
  // efeito como um `useEffect`, mesmo padrão de `AnonHome/index.test.tsx`.
  useFocusEffect: (effect: () => undefined | (() => void)) => {
    const { useEffect } = require('react');
    useEffect(effect, [effect]);
  },
}));

// useAuth (#149) mockado direto — capture.tsx é renderizado isolado em teste, sem o
// <AuthProvider> real da árvore do app (_layout.tsx), então a versão real lançaria
// "useAuth deve ser usado dentro de <AuthProvider>.".
const mockAuthState: { user: { id: string } | null } = { user: null };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: mockAuthState.user, loading: false, getToken: async () => 'mock-token' }),
}));

// #370: useAnonReturn mockado direto — a decisão de PARA ONDE o anônimo vai tem teste próprio
// (useAnonReturn.test.ts); aqui só interessa que o recovery de seed falho OBEDECE o destino que
// o hook devolve quando a sessão caiu, em vez de despejar o tutor no shell de tabs.
const mockAnonReturnState: { resolving: boolean; destination: '/onboarding' | '/capture' | '/anon-home' } = {
  resolving: false,
  destination: '/onboarding',
};
// #371: a SAÍDA não usa o hook — ela resolve no toque, e o `mockResolveDestination` é separado de
// propósito. Um mock só, compartilhado, esconderia exatamente o defeito que a saída tinha: destino
// congelado na montagem. Com dois, o teste consegue mudar o disco DEPOIS de a tela montar e provar
// que a saída enxerga a mudança.
const mockResolveDestination = jest.fn(
  async (): Promise<'/onboarding' | '/capture' | '/anon-home'> => '/onboarding',
);
jest.mock('@/hooks/useAnonReturn', () => ({
  useAnonReturn: (..._args: unknown[]) => mockAnonReturnState,
  resolveAnonReturnDestination: () => mockResolveDestination(),
}));

// #341: o seed em si é mockado (o hook real tem teste próprio em useOnboarding.test.ts), mas
// cada chamada FOTOGRAFA o store de onboarding no instante em que aconteceu. É o que fecha a
// prova ponta a ponta: se a rota não escrever a espécie vinda da vision antes de semear, o
// snapshot chega com `species: null` — exatamente a quebra silenciosa que a #334 diagnosticou,
// e que compilador e tipos não pegam.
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

// @clerk/expo (#149): SignUpSheet chama useSignUp() direto (Signal API, Core 3) — mockado como
// um objeto `signUp` mutável cujo `status` os testes avançam via os próprios mocks de
// create()/verifyEmailCode(), espelhando as transições reais (missing_requirements → complete).
// Auth sem senha: o cadastro não passa mais por `password()`, ver `SignUpSheet.tsx`.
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

// useRating mock com `submitted` mutável entre renders: submit() marca sucesso e o componente
// re-renderiza via act() no teste para refletir a confirmação visual.
// Compartilhado entre o bloco single e cada tile do grid do set (#114) — suficiente pra testar
// o fluxo, não isola submitted por tile.
// `errorKey` (não texto pronto) é o contrato do hook desde a revisão do PR #419: o status HTTP
// viaja em campo e a tela só vê chave de i18n.
const mockRatingState: { submitted: boolean; errorKey: string | null } = {
  submitted: false,
  errorKey: null,
};
// Envio de rating que dá certo — o padrão. Um teste que precisa da FALHA (revisão do PR #424)
// troca a implementação e os `beforeEach` abaixo restauram esta.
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

// useSetRating (#114) mock, mesmo padrão do useRating.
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

// #338: o consent deixou de ser um paredão dentro desta rota e virou a rota `/consent` (formSheet
// nativo, #508) disparada pelo CTA. A maioria dos testes deste arquivo é sobre o que vem DEPOIS do
// aceite, então eles semeiam o store direto; o GESTO em si (abrir a rota, aceitar, recusar, e a
// cerca "sem consent não há captura") é exercido no describe "consentimento" abaixo.
async function acceptConsent(_utils?: unknown) {
  await act(async () => {
    useConsentStore.setState({
      consent: { acceptedAt: new Date().toISOString(), policyVersion: CONSENT_POLICY_VERSION },
    });
  });
}

// A rota `/consent` não é montada neste teste (`CaptureRoute` é renderizado isolado) — mesma
// técnica que o arquivo já usa para simular a volta de `/permission-warmup`
// (`completePermissionWarmUp`): grava no `useConsentStore`/`useSheetReturnStore` exatamente o que
// a rota real gravaria antes de `router.back()`.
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

// Conta nós de um tipo nativo na árvore de `toJSON()` — o RNTL v14 removeu UNSAFE_queryAllByType,
// e a cerca de teclado da #341 precisa contar TextInput, não localizar um pelo testID (um campo
// novo sem testID passaria batido por qualquer query nominal).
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

// #569 (cerca de layout): acha um nó pelo testID na árvore de `toJSON()` — RNTL devolve a
// PRIMEIRA instância que casa, e este teste precisa da ÁRVORE (props.children, tipo, testID
// próprio) pra provar POSIÇÃO relativa, não só presença.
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

// Ordem de leitura (DFS) dos testIDs descendentes de um nó — é o que prova que a saída aparece
// ANTES do título no mesmo container, não só que os dois existem em algum lugar da árvore.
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
    // #339 pôs estado REAL no disco dentro do corredor da rota (marcador de job em voo, índice
    // do cartoon local). Sem zerar, um teste de `done` deixa cartoon indexado e um de `queued`
    // deixa marcador — e o teste seguinte abre a rota já com um reveal restaurado, medindo
    // outra tela. Foi assim que a cerca de teclado do #341 caiu na integração.
    await AsyncStorage.clear();
    mockGenerationState.error = null;
    mockRetryGeneration.mockClear();
    mockCopyText.mockClear();
    mockCaptureMessage.mockClear();
    useConsentStore.setState({ consent: null });
    useSheetReturnStore.setState({ consentResolution: null });
    // Um teste que navega pro CTA mas não resolve o consent deixaria a ação pendurada — o módulo
    // é singleton e vazaria para o próximo teste do arquivo.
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

    // O critério do #338: a rota `/consent` é quem apresenta o sheet — `/capture` não hospeda a
    // UI de consent. O conteúdo do sheet (checkbox, testIDs, consent_viewed) tem teste próprio em
    // `src/screens/Consent/index.test.tsx`; aqui só interessa o GATE.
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
      // acceptedAt é o instante do gesto real (gravado por `resolveConsentSheet`, que representa
      // o que a rota `/consent` faz no toque de "continuar"), não o da montagem da tela.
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

      // Recusa não deixa resíduo: a segunda tentativa navega de novo, sem penalidade.
      await press(getByTestId('capture-camera'));
      expect(mockRouterPush).toHaveBeenCalledTimes(2);
    });

    // Achado do review do PR #420: a volta da rota `/permission-warmup` chamava
    // openGuidedCapture()/pickPhoto() DIRETO, fora do runWithConsent. Não era bypass de consent
    // (handlePhotoReady segurava o generate), era coisa pior de usar: a câmera abria, o tutor
    // fotografava o pet e a foto sumia em silêncio. E é caminho alcançável de verdade —
    // `/permission-warmup` lê kind/source de params e o expo-router a registra como deep link.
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

      // E a intenção não se perde: aceitar destrava exatamente a ação que estava pendurada.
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

    // A ação pendurada em `@/lib/pendingConsentAction` recebe o MESMO objeto Consent que acabou
    // de ser gravado no store — um carimbo só, do gesto que a rota `/consent` resolveu.
    it('a ação retomada usa o Consent recém-aceito, não um velho', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('dev-generate'));
      await resolveConsentSheet(true);

      expect(mockGenerate).toHaveBeenCalledTimes(1);
      const consent = useConsentStore.getState().consent;
      expect(mockGenerate.mock.calls[0][3]).toEqual(consent);
    });

    // Cerca: nenhum caminho de captura chega ao pipeline pago sem o aceite explícito.
    it('sem consent, nenhum CTA de captura chama generate', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      for (const id of ['dev-generate', 'dev-generate-set', 'capture-camera', 'capture-library']) {
        await press(getByTestId(id));
        // Cada toque navega para `/consent`; recusar limpa a intenção pendurada e devolve o CTA.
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

    // #387 renomeou este teste: "sem Nino" passou a ser falso quando o banner ganhou o sticker
    // `concerned`. O que ele sempre mediu — e segue medindo — é que a apresentação `banner` NÃO
    // toma a tela com o NinoGuide de palco, que é a apresentação `mascot`. Nome que mente sobre
    // o que a asserção faz é o começo de uma cerca inútil.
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

    // #387 · gate do Paulo, 2026-07-22: "esse componente de aviso de erro está muito genérico,
    // será que ao invés de uma borda lateral esquerda vermelha, que tal tirar e deixar o
    // componente mais arredondado e adicionar um sticker emoji do Nino com uma cara que se liga a
    // erro?". A spec-10 §3 já prescrevia exatamente isso ("erro de sistema recuperável →
    // concerned"); esta é a primeira integração de USO do set (spec-10 §6).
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

      // QUAL sticker, não "um sticker". A spec-10 §2 tem cerca dura — `triste`/`raiva` não podem
      // aparecer em NENHUMA superfície de sistema no V1 — e uma asserção de mera presença deixaria
      // exatamente essa troca passar verde. `concerned`/`preocupado` é o que o §3 mapeia para
      // "erro de sistema recuperável".
      expect(sticker.props.source).toBe(
        require('../../assets/emoji/nino-emoji-preocupado.png') as unknown
      );
      // spec-10 §4 fixa 24pt como piso: abaixo disso o sticker vira borrão.
      expect(StyleSheet.flatten(sticker.props.style)?.width).toBeGreaterThanOrEqual(24);

      expect(banner.props.className).toContain('rounded-card');

      // CONTROLE POSITIVO do predicado: sem ele, um `queryAll` que não enxergasse className
      // nenhum devolveria [] para tudo e a asserção de baixo passaria com a barra vermelha
      // intacta na tela.
      const withClassName = banner.queryAll((n) => typeof n.props.className === 'string');
      expect(withClassName.length).toBeGreaterThan(0);
      expect(
        banner.queryAll((n) => String(n.props.className ?? '').includes('bg-destructive'))
      ).toHaveLength(0);
    });

    // ── #344: nenhum 429 chega ao usuário como erro cru, em nenhum cenário ────────────────────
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

      // Nunca pode aparecer renderizado — é literalmente a lei da issue.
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
        // A lei: nada do vocabulário do wire chega à árvore renderizada.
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
          // 42 segundos do Retry-After-generation é telemetria; não pode virar promessa na tela.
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

      // ── #388 · nenhum estado de falha é uma TELA MUDA ────────────────────────────────────────
      //
      // O gate do Paulo em 2026-07-22 disse duas coisas sobre o #308: "ficou um vazio na tela já
      // que não houve geração" e, sobre a tela de limite, "não vejo o Nino aparecendo na tela pra
      // dar mais vida, junto com os avisos". MEDIDO em 2026-07-25, os dois casos que ele nomeou
      // JÁ ESTAVAM RESOLVIDOS — pelo #344, que mergeou TRÊS DIAS DEPOIS do gate:
      //
      //   - limite de geração (as três cotas + burst + 429 desconhecido) → apresentação `mascot`,
      //     NinoGuide de palco. Coberto pelas cercas do #344 logo acima.
      //   - falha de conexão → apresentação `banner`, na tela de captura, que tem o
      //     `capture-mascot-hint` e, desde o #387, o sticker `preocupado`.
      //
      // Então o que a #388 entrega não é uma tela nova: é a CERCA que impede o defeito de voltar
      // por uma porta que ninguém está olhando — uma apresentação NOVA que nasça sem rosto. É
      // exatamente assim que a família ficou muda da primeira vez.
      //
      // A exceção `system` é DELIBERADA e está declarada aqui, não escondida: o #344 tirou o 429
      // da "fronteira fria de sistema" justamente pra ele falar na voz do Nino, e o que sobrou em
      // `system` é o erro que não é sobre o pet (hoje só `unauthorized` — "atualize o app"). Se
      // alguém puser um rosto lá, ESTE TESTE FICA VERMELHO de propósito: é decisão de produto que
      // passa pelo gate do Paulo, não mudança de contrabando.
      // Se uma apresentação NOVA entrar no union, esta linha cai primeiro — e quem a adicionou é
      // obrigado a dizer, nos testes abaixo, que rosto ela tem. Sem isso a #388 se repete.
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

      // A exceção, DECLARADA em vez de escondida. Se alguém puser um rosto aqui, este teste fica
      // vermelho de propósito: é decisão de produto que passa pelo gate do Paulo, não mudança de
      // contrabando. (O teste "renderiza 403 como tela de sistema, sem rosto nem retry", acima,
      // é o irmão desta asserção — este aqui existe para amarrá-la à família das três.)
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

      // #342: os QUATRO guards são causas diferentes, com conserto diferente — e por isso com
      // fala diferente. Uma fala só pros quatro é o "tenta de novo" pelado que a issue recusa.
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

      // O outro discurso: a culpa é nossa. Aqui pedir foto nova seria empurrar o problema pro
      // tutor — a tela não pode oferecer isso como caminho principal.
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
          // Nenhuma das quatro dicas de foto aparece neste discurso.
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
      // #291: foto pronta espera confirmação — generate() ainda não disparou.
      expect(mockTrack).not.toHaveBeenCalledWith('photo_uploaded', expect.anything());
      expect(mockGenerate).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.press(getByTestId('photo-confirm-use'));
      });

      expect(mockTrack).toHaveBeenCalledWith('photo_confirmed', {
        source: 'library',
        anon_session_id: 'anon-session-test',
        // #342: sem 2ª tentativa em jogo, a foto veio sem orientação prévia.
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

        // Os dois toques no MESMO act: setPendingPhoto(null) do primeiro toque ainda não
        // commitou quando o segundo lê o state — é a corrida que o achado do Sherlock provou.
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
        // #291: guided-camera some, mas quem assume é a prévia de confirmação — não o generate.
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
          // #369: `null` é o FUNIL, e é a asserção que importa aqui. O aha-first (ADR 0002) gera
          // antes de existir pet; mandar um `petId` daqui inventaria um vínculo que não existe.
          null,
        );
        expect(queryByTestId('photo-confirm')).toBeNull();
      });

      // A OUTRA porta da captura (#369): vindo do Perfil, o `petId` da rota tem que atravessar até
      // o enqueue. Sem ele a regeração nasce órfã (`generation_jobs.pet_id` nulo) e o cartoon novo
      // não é de pet nenhum — some da dedup do mini-set, da retenção por pet e do reclaim.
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
      // mockReset e não mockClear: um `mockImplementationOnce` pendurado (a cerca que segura o
      // reclaim em voo) sobreviveria ao clear e contaminaria o teste seguinte.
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
      // #342: a trava do review prompt é estado de módulo (store) e não se solta sozinha na
      // mesma sessão — sem este reset, o 1º teste que reprova o likeness contamina os seguintes.
      useReviewPromptGateStore.getState().resetReviewPromptGate();
      // #343: a ficha "uma vez por sessão" também é estado de módulo. Sem soltá-la, só o primeiro
      // teste que pede review passaria — e o resto passaria a verde pelo motivo errado.
      resetReviewPromptSessionForTests();
      mockGenerationState.identity = null;
      mockGenerationState.jobId = 'job-1';
      useOnboardingStore.getState().reset();
      seedStoreSnapshots.length = 0;
    });

    // ── #344 (revisão do PR #419): a lei "nenhum 429 cru, em nenhum cenário" tinha um buraco.
    // As cercas antigas renderizavam sempre a TELA DE FALHA, onde `portraitUrl` é null e os nós
    // de rating nem entram na árvore. O reveal COM retrato e rating falhando é um sítio de render
    // vivo, e era exatamente ele que imprimia `rating falhou (429)`.
    describe('cerca: rating falhando no reveal não vaza vocabulário do wire (#344)', () => {
      const RAW_WIRE =
        /statusCode|ThrottlerException|Too Many Requests|quota_exhausted|guard_|generation_failed|\b429\b|falhou \(/;

      it.each([429, 500, 404, 400, null])(
        'falha %s do rating vira copy traduzida na tela, nunca o texto cru',
        async (status) => {
          // Chave produzida pelo classificador REAL: a cerca cobre hook -> UI, não só o JSX.
          mockRatingState.errorKey = classifyRatingDegradedState(status).bodyKey;

          const { getByTestId, toJSON } = await render(<CaptureRoute />);

          const rendered = JSON.stringify(toJSON());
          expect(getByTestId('rating-error')).toBeTruthy();
          expect(rendered).not.toMatch(RAW_WIRE);
          // E é copy de verdade, não a chave crua vazando por falta de tradução.
          expect(rendered).not.toMatch(/rating\.error\.|generation\.error\./);
        },
      );

      it('o 429 do rating fala como um 429, sem takeover: segue linha inline no reveal', async () => {
        mockRatingState.errorKey = classifyRatingDegradedState(429).bodyKey;

        const { getByTestId, getByText, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('rating-error')).toBeTruthy();
        expect(getByText('Recebi rápido demais e não consegui registrar. Toca de novo.')).toBeTruthy();
        // O reveal continua de pé: a falha do rating não vira tela de erro.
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
      // "rating-submit" só existe no fluxo negativo — coração auto-envia, sem botão extra.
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

    // #340 — salvar na galeria é irmão do compartilhar, e igualmente livre: nenhum dos dois
    // pede conta. O sheet é o mesmo (o formato é ortogonal à ação); só o `intent` muda.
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

    // #508 (retomada) — CERCA DA SEQUÊNCIA, não das metades isoladas. As cercas de
    // `shareCorridorAnonimo.test.tsx` já provam que o motor (captureRef → Sharing/MediaLibrary)
    // funciona sem conta e no formato certo — mas elas montam `SingleReveal` direto, injetando a
    // escolha por uma ponte de teste que faz o papel da rota. Isso é exatamente o que deixou o
    // defeito real passar batido: no device, quem consumia `useSheetReturnStore.shareChoice` era
    // `SingleReveal` — um componente ANINHADO dentro de `capture.tsx`, não uma tela — e
    // `useFocusEffect` num componente aninhado nunca recebia o evento de foco que o dismiss do
    // sheet emite (medido: o executor nunca era chamado). Este teste monta `CaptureRoute`, a ROTA
    // de verdade, e escreve no store exatamente o que `ShareFormatScreen` escreve antes de
    // `router.back()` — sem tocar em nenhuma prop do `SingleReveal` diretamente. Se a consumação
    // do store voltar a morar dentro de `SingleReveal` (regressão para o desenho antigo), esta
    // cerca sozinha NÃO cai — o mock de `useFocusEffect` deste arquivo não modela a diferença entre
    // "sou uma tela" e "sou um componente aninhado" (é a mesma cegueira que deixou o defeito
    // original passar). Quem cai nesse caso é a cerca irmã em `shareCorridorAnonimo.test.tsx`
    // ("SingleReveal sozinho NÃO reage a shareChoice"): as duas juntas são o que este repo consegue
    // provar hoje sem um navegador de verdade montado.
    it('a escolha do sheet chega ao executor pelo caminho da ROTA (#508)', async () => {
      const { getByTestId } = await render(<CaptureRoute />);

      await act(async () => {
        fireEvent.press(getByTestId('reveal-share'));
      });
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/share-format',
        params: { portraitUrl: 'http://x/heroi.png', jobId: 'job-1', intent: 'share' },
      });

      // O que a rota `/share-format` faz de verdade antes de `router.back()`: grava a escolha no
      // store. Nenhuma prop do `SingleReveal` é tocada aqui — só o store, como no device.
      await act(async () => {
        useSheetReturnStore.getState().completeShareChoice({ format: 'feed', intent: 'share' });
      });

      await waitFor(() => expect(mockShareAsync).toHaveBeenCalled());
      expect(mockCaptureRef).toHaveBeenCalled();
      // O marcador é consumido pela rota — não sobrevive para um próximo foco reexecutar a mesma
      // escolha (a mesma garantia que `AnonHomeScreen`/`PetShareScreen` já davam).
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

      // 👍 auto-envia (hierarquia §4 — sem botão "Enviar" extra no caminho feliz).
      await act(async () => {
        fireEvent.press(getByTestId('rating-legal'));
      });
      // O mock de useRating não é reativo por si só — força um novo render para refletir
      // `mockRatingState.submitted = true` (setado pelo mockSubmit acima).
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

    // #342: o likeness é a promessa inteira do hook. Quando ele quebra, o app não pode só guardar
    // a resposta e pedir cadastro — ele devolve uma segunda tentativa, com orientação.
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

        // `onRetake` do reveal é o `reset()` do useGeneration: volta pro passo da foto sem
        // re-enfileirar nada. O anonSessionId persiste, então o próximo enqueue já cai no balde de
        // regeração pela classificação do servidor (generation.repository.ts).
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
        // O reveal volta inteiro: plano, compartilhar e refazer continuam à mão.
        expect(utils.getByTestId('reveal-plan-cta')).toBeTruthy();
        expect(utils.getByTestId('reveal-share')).toBeTruthy();
        expect(utils.getByTestId('reveal-retake')).toBeTruthy();
        // E recusar NÃO é um gesto de satisfação: o review prompt segue trancado.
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

      // A parte "guiada" só existe se a dica sobreviver à troca de tela: quem aceita sai do reveal
      // e vai tirar a foto nova em outro lugar.
      it('a dica viaja com o usuário: a tela de captura mostra a MESMA orientação', async () => {
        const utils = await render(<CaptureRoute />);

        await reprovarLikeness(utils, ['cor-errada']);
        await act(async () => {
          fireEvent.press(utils.getByTestId('guided-retry-accept'));
        });

        // reset() do hook é mockado, então simulamos o retorno ao estado idle na re-renderização.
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

      // Revisão do PR #424: o 👍 sempre teve `if (!jobId) return`, o 👎 não. Sem job não há o que
      // avaliar (o envio nem acontece) nem o que travar — e um bloqueio de chave `null` gravado
      // aqui travaria leituras `null` de outros pontos do funil de graça.
      it('👎 sem jobId não grava trava nenhuma nem abre o fluxo negativo', async () => {
        mockGenerationState.jobId = null;
        const utils = await render(<CaptureRoute />);

        await act(async () => {
          fireEvent.press(utils.getByTestId('rating-ruim'));
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.size).toBe(0);
        expect(utils.queryByTestId('rating-tags')).toBeNull();
      });

      // ── Revisão do PR #424: o 👎 que falha não pode sumir junto com o bloco de rating.
      //
      // `submitNegativeRating` abre a 2ª tentativa no MESMO toque que dispara o POST, antes da
      // resposta. Com o aviso de falha morando dentro do bloco de rating, a oferta levava o aviso
      // embora e o rating negativo morria calado — assimetria feia: o 👍 que falha continuava
      // recuperável, o 👎 não. A rota É throttled (`@Throttle({ generation: … })`), então o 429
      // aqui é cenário vivo, não hipótese. A AC da issue diz "continua sendo REGISTRADO"; disparar
      // e perder não é registrar.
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
          // A oferta continua de pé: recuperar o rating não tira o tutor da 2ª tentativa.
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
      // ── A REGRESSÃO QUE DEFINE A #343. O reveal é um momento legítimo pela régua da Apple, e
      // mesmo assim está RECUSADO (§11.4): gastar uma das 3 fichas anuais e cegas num usuário
      // sobre quem não se sabe nada — inclusive se o cartoon ficou parecido — é o pior negócio
      // possível. Nenhum caminho pode voltar a pedir avaliação por ter simplesmente revelado.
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

      // O gesto é o TOQUE no 👍, não a confirmação do POST: o rating falha em silêncio (o hook
      // guarda o erro em `errorKey`) e amarrar a avaliação ao `submitted` faria a ficha depender
      // da rede. Mesma leitura que a #342 usa pra TRANCAR já no toque do 👎.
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

      // #342 reverte a leitura da #7 ("sem gate de sentimento"): o canon (spec-06 §9.4 e §13) diz
      // que o review prompt fica BLOQUEADO no caminho do likeness reprovado. São 3 fichas anuais e
      // cegas por instalação; gastar uma em cima de "esse não é o meu cachorro" é o pior momento
      // possível. A cerca abaixo é sobre o módulo nativo, não sobre a nossa flag interna.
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

      // ── Escopo por job, ponta a ponta (revisão do PR #424)
      //
      // O teste anterior com este nome era VAZIO: ele apertava 👍, e o 👍 solta a trava ANTES da
      // asserção — provava `releaseReviewPrompt`, nada sobre escopo. Reescrever a leitura da store
      // pra "sessão inteira" deixava a suíte com 185/185 verdes.
      //
      // Os dois testes abaixo cobrem as duas direções sem apertar 👍 (que solta a trava e por isso
      // não prova escopo nenhum). O gesto de satisfação vem do consumidor real da #343,
      // `requestReviewForGesture` — o mesmo que o share/save chamam:
      //  · A trava não VAZA de A pra B (mata a leitura de sessão)
      //  · A trava não FICA PRESA em A quando B também é reprovado (mata "primeiro bloqueio vence")
      // O unitário da store (`stores/useReviewPromptGateStore.test.ts`) prova o mesmo no nível da
      // store; aqui é a fiação real da tela.
      it('reprovar o cartoon A não emudece o review do cartoon B (sem 👍 no meio pra soltar a trava)', async () => {
        useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', 'job-anterior');

        await render(<CaptureRoute />);
        await act(async () => {
          await requestReviewForGesture('shared', 'job-1');
        });

        await waitFor(() => expect(mockRequestReview).toHaveBeenCalled());
      });

      // O cenário que a #342 EXISTE pra produzir: reprovou A → segunda tentativa → reprovou B.
      // Com "primeiro bloqueio vence" o job travado congelava em A, `blockedFor('job-1')` dava
      // false e o prompt de estrela caía justamente em cima de quem disse "não é o meu cachorro"
      // pela segunda vez — e, como a trava do job é a PRIMEIRA de todas (antes de qualquer await),
      // um vazamento aqui levaria junto a ficha de uma vez por instalação.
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
        // Um gesto de satisfação POSTERIOR no mesmo cartoon (compartilhar/salvar) também não
        // destrava: quem disse que o desenho não é o pet dele não vira promotor por compartilhar
        // o mesmo desenho depois.
        await act(async () => {
          await requestReviewForGesture('shared', 'job-1');
        });

        expect(useReviewPromptGateStore.getState().blockedJobs.get('job-1')).toBe(
          'negative-likeness',
        );
        expect(mockRequestReview).not.toHaveBeenCalled();
        // A ficha de "uma vez por instalação" não pode ser queimada por um vazamento.
        expect(mockMarkPromptedForReview).not.toHaveBeenCalled();
      });

      // A trava é do CARTOON: soltar a de A (👍 corrigindo o veredito) não pode soltar a de B.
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

    // ── #341: nome DEPOIS do reveal, signup DEPOIS do nome (spec-06 §9.1, linhas 8 e 9).
    describe('nome do pet pós-reveal (#341)', () => {
      it('pergunta o nome depois do reveal, e o signup ainda não apareceu', async () => {
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('pet-name-prompt')).toBeTruthy();
        // A ordem É o produto: o pedido de conta só existe depois que o nome foi resolvido.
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

        // O reveal deixa de ser "ficou pronto" e vira "o Bidu ficou pronto" (§10.2: toda
        // pergunta do Nino se manifesta no que ele devolve).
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
        // O bloco do nome é renderizado ao lado do rating de likeness, então a mesma frase é lida
        // por quem aprovou E por quem acabou de dizer "não é o meu pet". Elogiar o resultado ali
        // seria mentira emocional (ADR 0007) — elogiar é papel do reveal, não desta pergunta.
        const { getByTestId, getByText } = await render(<CaptureRoute />);

        const prompt = 'Me conta uma coisa: como o seu pet se chama?';
        expect(getByText(prompt)).toBeTruthy();

        await press(getByTestId('rating-ruim'));

        // Depois do veredito negativo, a pergunta continua de pé e continua a MESMA.
        expect(getByTestId('pet-name-prompt')).toBeTruthy();
        expect(getByText(prompt)).toBeTruthy();
      });

      it('não pergunta o nome de novo a quem já tem sessão', async () => {
        mockAuthState.user = { id: 'user-1' };
        const { queryByTestId } = await render(<CaptureRoute />);

        expect(queryByTestId('pet-name-prompt')).toBeNull();
      });
    });

    // #341: o corredor do reveal PRECISA rolar. `SingleReveal` + o passo do nome passam da altura
    // de um iPhone SE, e nada ali encolhe depois que a imagem carrega — sem scroll, os botões do
    // nome ficam abaixo da dobra, e como o signup só aparece depois do passo do nome, um nome
    // inalcançável tornaria o signup inteiro inalcançável. Um teste de árvore não mede altura,
    // mas mede a existência do container, que é o que um refactor distraído removeria.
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
      // O signup só existe depois do passo do nome. Todo teste deste bloco atravessa esse passo
      // primeiro, do jeito que o usuário atravessa.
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
        // §11.5 tem DUAS metades, e até a revisão do PR #427 só a primeira era testada.
        // (1) Vende CONTINUIDADE: o que a conta entrega é o cuidado que segue.
        expect(body).toMatch(/carteira de vacina/);
        // (2) NUNCA a custódia do arquivo. Esta é a metade que faltava: sem a frase que diz em
        // voz alta que o cartoon já é dele, a copy podia deslizar pra "crie a conta pra não
        // perder o cartoon" sem nenhum teste reclamar. Compartilhar e salvar são livres sem
        // conta (#340) e continuam na tela ao lado do pedido, provando a frase.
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

        // §9.5 (Ross, +131% de ativação): em nenhum estado a única porta é pra frente.
        const decline = utils.getByTestId('signup-decline');
        expect(utils.getByText('Agora não')).toBeTruthy();

        await press(decline);

        expect(utils.queryByTestId('signup-invite')).toBeNull();
        expect(utils.queryByTestId('signup-cta')).toBeNull();
        // Estado coerente: o reveal continua inteiro, compartilhar/salvar intactos, nada de
        // erro nem de pendência acusatória.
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
        // #346: o pós-signup deixou de ser o formulário de 8 campos e virou a entrevista do
        // Nino. `/pet-profile` continua existindo, mas só como recuperação do seed (abaixo).
        expect(mockRouterReplace).toHaveBeenCalledWith('/nino-interview');
      });

      // ── #341 / #334: o teste que teria pego o silêncio. Depois que a #337 removeu os steps
      // mortos do onboarding, NADA em produção chamava `setSpecies` — o seed pós-signup sempre
      // caía em `missing_species`, disparava `pet_seed_failed` e o usuário nunca era roteado
      // adiante. Compilador e tipos ficaram calados; só um teste que olha o ESTADO no instante
      // do seed pega isso.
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

        // Em nenhum momento a rota oferece a escolha de espécie: ela foi MEDIDA na foto.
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
        // O estado NO INSTANTE do seed: espécie e nome presentes. Sem o wiring do identity,
        // `species` chega `null` aqui e o seed real estoura `missing_species`.
        expect(seedStoreSnapshots[0]).toEqual({
          species: 'dog',
          petName: 'Bidu',
          hasVisionIdentity: true,
        });
        // O pós-signup é a entrevista do Nino (#346), não mais o formulário de 8 campos.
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
        // O cenário real, na MESMA rota montada: 1º cartoon de um cachorro, "refazer foto", 2ª
        // foto de um gato cuja vision devolve `null` (confiança abaixo do piso, contrato §2). Se
        // a identidade do 1º job sobrevivesse, o seed criaria o gato como cachorro. O job novo
        // limpa primeiro e só escreve se a vision disser alguma coisa.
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
        // Contrato §2: `identity` vem `null` inteira quando a confiança fica abaixo de 0.55, a
        // vision não vê pet ou a espécie é nula. Não é caso de adivinhar "dog".
        mockGenerationState.identity = null;
        await render(<CaptureRoute />);

        expect(useOnboardingStore.getState().visionIdentity).toBeNull();
        expect(useOnboardingStore.getState().species).toBeNull();
        expect(mockTrack).not.toHaveBeenCalledWith('vision_identity_received', expect.anything());
      });

      // Revisão do PR #427 (#341): pular o nome deixou de ser uma FALHA de seed. Antes o seed
      // estourava `missing_name`, nenhum pet era criado, e a rota desviava esse usuário pro
      // `/pet-profile` — o formulário de 8 campos que a #346 acabou de matar como anticlímax.
      // Isso furava o próprio critério de aceite da #341 ("após o signup o pet é criado de
      // fato") e contradizia "pular é caminho de primeira classe". Agora o pet nasce igual, com
      // o nome de fallback, e o destino é o MESMO de quem respondeu.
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

        // Pula pelo botão de verdade, do jeito que o usuário pula.
        await press(utils.getByTestId('pet-name-skip'));

        mockAuthState.user = { id: 'user-1' };
        await act(async () => {
          useSheetReturnStore.getState().completeSignUp();
        });
        await act(async () => {
          utils.rerender(<CaptureRoute />);
        });

        await waitFor(() => expect(mockSeed).toHaveBeenCalled());
        // O estado no instante do seed: espécie medida na foto, nome vazio. O seed não reclama.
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

      // #370: os DOIS `replace` sem guarda que despejavam o anônimo no shell de tabs. O seed só
      // é tentado com `authUser` (efeito acima), mas a REJEIÇÃO chega marcada `unauthenticated`
      // quando a sessão cai no meio do caminho (`petSeedFailureReason`) — e é exatamente esse
      // instante, sem sessão, que o toque no recovery mede aqui.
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

        // A sessão caiu: o próximo render já lê `authUser` null, exatamente o cenário que a
        // issue existe pra fechar (o guard tem que decidir no INSTANTE do toque, não no do efeito).
        mockAuthState.user = null;
        mockAnonReturnState.destination = '/anon-home';
        await act(async () => {
          rerender(<CaptureRoute />);
        });

        fireEvent.press(getByTestId('pet-seed-create-profile'));

        expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
        expect(mockRouterReplace).toHaveBeenCalledWith('/anon-home');
      });

      // ────────────────────────────────────────────────────────────────────────────────────────
      // #522 · O RECLAIM DO FUNIL (contrato §6.2)
      //
      // O caminho padrão — signup → seed → entrevista — nunca chamava
      // `/onboarding/signup-mini-set`: só a casa anônima (#439) chamava. Consequência medida no
      // servidor: as gerações do funil ficavam com `requested_by` nulo, o pet nascia sem retrato e
      // a varredura de retenção apagava em 30 dias o cartoon que o app prometeu guardar.
      //
      // Estas cercas seguram as DUAS metades do contrato, que falham por motivos diferentes:
      // a ordem (depois do seed, senão o presente de signup é avaliado sem pet e não sai) e a
      // incondicionalidade (mesmo com seed falho, senão a geração fica sem dono justamente para
      // quem já teve um problema).
      // ────────────────────────────────────────────────────────────────────────────────────────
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
          // A ORDEM é o contrato: antes do seed, o servidor avalia o presente de signup num tutor
          // que ainda não tem pet e devolve `enqueued: 0` — o retrato aparece, o presente não.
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
          // O seed falhou: o destino continua sendo a tela de erro, não a entrevista.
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

        // A outra metade da mesma decisão. `apiRequest` não tem timeout e `fetch` pendurado não
        // volta nunca (#491): sem teto, o preço de esperar o retrato seria prender o tutor no
        // reveal para sempre, sem spinner e sem saída. O reclaim segue em voo depois do teto.
        // #551: causa medida (não a hipótese de fake timer "vazando" entre arquivos, nem de
        // estado de módulo não resetado — o `beforeEach` da suíte já zera stores/AsyncStorage).
        // Sob timer FALSO, o `waitFor` da testing-library cutuca em ciclos de
        // `act(advanceTimersByTimeAsync(interval))` + flush até vencer o teto — com o `interval`
        // default (50ms) e teto de 10s falsos, isso é até 200 ciclos, cada um custando tempo REAL
        // de CPU (esta rota é a mais pesada da suíte). A SOMA desses ciclos estourava o timeout
        // REAL de 5s do próprio jest — a asserção media tempo falso, mas o teste inteiro corria
        // contra o relógio de verdade, e sob contenção (suíte em paralelo, ou instrumentação como
        // `--detectOpenHandles`) o estouro é reproduzível. Jest NÃO cancela a função da closure
        // quando estoura o timeout: ela segue rodando em background, e o `finally` (useRealTimers)
        // só roda quando essa continuação órfã terminar — TARDE, no meio de um teste seguinte,
        // sujando o `act()` dele. Foi assim que "testID não encontrado" apareceu em outros testes
        // deste describe (medido: 40 deles, reproduzido com
        // `jest capture.test.tsx --runInBand --detectOpenHandles`). Dois ajustes, os dois
        // necessários (confirmado testando cada um isolado): `interval` maior reduz os ciclos de
        // ~200 pra ~4, e o 3º argumento do `it` desacopla o teto REAL deste teste do default
        // ambiente de 5s — insuficiente pra qualquer coisa que rode sob carga.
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

        // Sem isto o servidor tem o retrato e a TELA não: `useCreatePetProfile` grava no cache (e
        // no disco) o pet como o `POST /pets` o devolveu — sem avatar, porque o reclaim ainda nem
        // tinha acontecido. O tutor via o mascote no lugar do cartoon até o próximo cold start.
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

      // #384 · gate do Paulo, 2026-07-22: "tem um quadrado envolvendo os dois botões abaixo, sem
      // padrão nenhum e com cara de slop porque tem um padding enorme". A causa era `height: 280`
      // escrito DUAS vezes (na superfície e no View interno), então o conteúdo não definia a
      // altura em momento nenhum — dois botões dentro de uma caixa de 280pt, com `gap-10`.
      it('a caixa de recuperação tem a altura do conteúdo, não um número mágico (#384)', async () => {
        mockImageBehavior.mode = 'error';
        const { getByTestId } = await render(<CaptureRoute />);
        await waitFor(() => expect(getByTestId('reveal-image-error')).toBeTruthy());

        const recovery = getByTestId('reveal-recovery-surface');

        // CONTROLE POSITIVO. Sem ele a cerca fica vacuamente verde: se a caixa medida não for a
        // que contém os botões, a asserção de altura abaixo não fala sobre o defeito do Paulo.
        expect(within(recovery).queryByTestId('reveal-retry')).not.toBeNull();
        expect(within(recovery).queryByTestId('reveal-retake')).not.toBeNull();

        // A altura vem do conteúdo. Duas vias, porque o defeito tem duas portas: NativeWind não
        // computa estilo sob jest (o `className` chega cru no host), então medir só
        // `props.style` deixaria `h-[280px]`/`min-h-[280px]` entrarem com a cerca verde.
        for (const node of [recovery, within(recovery).getByTestId('reveal-retry')]) {
          const style = StyleSheet.flatten(node.props.style);
          expect(style?.height).toBeUndefined();
          expect(style?.minHeight).toBeUndefined();
          expect(node.props.className ?? '').not.toMatch(/\b(min-)?h-\[/);
        }

        // O espaçamento é AFIRMADO, não só negado: `gap-3` é o mesmo par pílula-primária →
        // link-de-texto que o estado feliz já usa (reveal-plan-cta → reveal-retake). Negar só o
        // `gap-10` deixaria `gap-9` passar dizendo a mesma coisa errada — que os dois são pares.
        expect(recovery.props.className).toContain('gap-3');
      });

      // #384/#385 · DÍVIDA DECLARADA, e o motivo é técnico, não preguiça.
      //
      // A spec-01 §5 virou normativa quando os dois últimos glass do reveal morreram ("zero
      // FloatingSurface nesta tela"), e claim normativo sem cerca é dívida
      // (docs/agents/cercas-de-teste.md). A cerca natural seria por IDENTIDADE de componente
      // (`UNSAFE_queryAllByType(FloatingSurface)`), mas ela NÃO É CONSTRUÍVEL aqui: o RNTL 14
      // removeu as queries UNSAFE_*ByType, e a árvore do `test-renderer` só expõe elementos HOST
      // (`TestInstance.type` é `string`) — componentes compostos não aparecem nela.
      //
      // As alternativas foram consideradas e recusadas por serem cercas que MENTEM:
      // - por classe/testID: o FloatingSurface recebe o testID de quem o chama, então "não existe
      //   testID X" não diz nada sobre o componente;
      // - pelo host de saída: em modo sólido ele renderiza uma View comum, indistinguível de
      //   qualquer outra; em modo blur, um BlurView — o resultado dependeria do modo que o
      //   ambiente de teste calha de escolher, e não haveria controle positivo possível;
      // - por grep de import: contornável por alias, e este repo já rejeitou cerca de grep no
      //   corredor de share (ver o cabeçalho de shareCorridorAnonimo.test.tsx).
      //
      // Enquanto não houver forma honesta, o claim é sustentado por REVIEW, e está escrito aqui
      // para que a próxima pessoa não confunda ausência de cerca com ausência de regra.


      it('mostra o shimmer e não mostra o painel de ações enquanto a imagem carrega', async () => {
        mockImageBehavior.mode = 'pending';
        const { getByTestId, queryByTestId } = await render(<CaptureRoute />);

        expect(getByTestId('reveal-shimmer')).toBeTruthy();
        // Nunca moldura vazia com botões órfãos (achado da Lupa, spec-01 §6).
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        // Rating e CTA de plano esperam o reveal de verdade — pedir avaliação/plano de uma
        // imagem invisível não faz sentido (achado Frida, #280).
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        // #341: o nome também espera a imagem pintar. Perguntar sobre um pet que ainda não
        // apareceu é pergunta antes do valor (spec-06 §9.1 / §10.1).
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        // O disco fica (palco pronto pro cutout) — só o shimmer ocupa o lugar da imagem.
        // #285: era `reveal-stage-disc`. O disco morreu na emenda Aconchego v2 (spec-01 §2), e o
        // que sustenta o cutout agora é sombra de contato + glow. A spec mantém os DOIS no
        // carregamento de propósito: "o shimmer é o alguém em cena, então o suporte fica".
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        // O disco não pode voltar: foi o gate do Paulo que o reprovou, não uma preferência.
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        // Título/subtítulo esperam o reveal de verdade — fanfarra antes do resultado seria
        // "mentira emocional" (ADR 0007, achado Frida, #280).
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
        // Disco vazio não é palco, é uma mancha de 260pt (achado Frida, #280).
        // #285: o suporte do herói some junto com o herói. Antes era o disco; hoje são os dois.
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        // Título/subtítulo não celebram uma falha (ADR 0007, achado Frida, #280).
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        // "Refazer foto" é a saída do estado de erro — sempre disponível, não só o retry.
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
        // Nunca moldura vazia com botões órfãos (achado da Lupa, spec-01 §6).
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        // Rating e CTA de plano esperam o reveal de verdade — pedir avaliação/plano de uma
        // imagem invisível não faz sentido (achado Frida, #280).
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        // #341: o nome também espera a imagem pintar. Perguntar sobre um pet que ainda não
        // apareceu é pergunta antes do valor (spec-06 §9.1 / §10.1).
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        // O disco fica (palco pronto pro cutout) — só o shimmer ocupa o lugar da imagem.
        // #285: era `reveal-stage-disc`. O disco morreu na emenda Aconchego v2 (spec-01 §2), e o
        // que sustenta o cutout agora é sombra de contato + glow. A spec mantém os DOIS no
        // carregamento de propósito: "o shimmer é o alguém em cena, então o suporte fica".
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        // O disco não pode voltar: foi o gate do Paulo que o reprovou, não uma preferência.
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        // Título/subtítulo esperam o reveal de verdade — fanfarra antes do resultado seria
        // "mentira emocional" (ADR 0007, achado Frida, #280).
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
        // Disco vazio não é palco, é uma mancha de 260pt (achado Frida, #280).
        // #285: o suporte do herói some junto com o herói. Antes era o disco; hoje são os dois.
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        // Título/subtítulo não celebram uma falha (ADR 0007, achado Frida, #280).
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        // "Refazer foto" é a saída do estado de erro — sempre disponível, não só o retry.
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
        // Nunca moldura vazia com botões órfãos (achado da Lupa, spec-01 §6).
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        // Rating e CTA de plano esperam o reveal de verdade — pedir avaliação/plano de uma
        // imagem invisível não faz sentido (achado Frida, #280).
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        // #341: o nome também espera a imagem pintar. Perguntar sobre um pet que ainda não
        // apareceu é pergunta antes do valor (spec-06 §9.1 / §10.1).
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        // O disco fica (palco pronto pro cutout) — só o shimmer ocupa o lugar da imagem.
        // #285: era `reveal-stage-disc`. O disco morreu na emenda Aconchego v2 (spec-01 §2), e o
        // que sustenta o cutout agora é sombra de contato + glow. A spec mantém os DOIS no
        // carregamento de propósito: "o shimmer é o alguém em cena, então o suporte fica".
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        // O disco não pode voltar: foi o gate do Paulo que o reprovou, não uma preferência.
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        // Título/subtítulo esperam o reveal de verdade — fanfarra antes do resultado seria
        // "mentira emocional" (ADR 0007, achado Frida, #280).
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
        // Disco vazio não é palco, é uma mancha de 260pt (achado Frida, #280).
        // #285: o suporte do herói some junto com o herói. Antes era o disco; hoje são os dois.
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        // Título/subtítulo não celebram uma falha (ADR 0007, achado Frida, #280).
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        // "Refazer foto" é a saída do estado de erro — sempre disponível, não só o retry.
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
        // Nunca moldura vazia com botões órfãos (achado da Lupa, spec-01 §6).
        expect(queryByTestId('reveal-actions-panel')).toBeNull();
        // Rating e CTA de plano esperam o reveal de verdade — pedir avaliação/plano de uma
        // imagem invisível não faz sentido (achado Frida, #280).
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        expect(queryByTestId('signup-cta')).toBeNull();
        // #341: o nome também espera a imagem pintar. Perguntar sobre um pet que ainda não
        // apareceu é pergunta antes do valor (spec-06 §9.1 / §10.1).
        expect(queryByTestId('pet-name-prompt')).toBeNull();
        // O disco fica (palco pronto pro cutout) — só o shimmer ocupa o lugar da imagem.
        // #285: era `reveal-stage-disc`. O disco morreu na emenda Aconchego v2 (spec-01 §2), e o
        // que sustenta o cutout agora é sombra de contato + glow. A spec mantém os DOIS no
        // carregamento de propósito: "o shimmer é o alguém em cena, então o suporte fica".
        expect(getByTestId('reveal-ambient-glow')).toBeTruthy();
        expect(getByTestId('reveal-contact-shadow')).toBeTruthy();
        // O disco não pode voltar: foi o gate do Paulo que o reprovou, não uma preferência.
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        // Título/subtítulo esperam o reveal de verdade — fanfarra antes do resultado seria
        // "mentira emocional" (ADR 0007, achado Frida, #280).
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
        // Disco vazio não é palco, é uma mancha de 260pt (achado Frida, #280).
        // #285: o suporte do herói some junto com o herói. Antes era o disco; hoje são os dois.
        expect(queryByTestId('reveal-ambient-glow')).toBeNull();
        expect(queryByTestId('reveal-contact-shadow')).toBeNull();
        expect(queryByTestId('reveal-stage-disc')).toBeNull();
        expect(queryByTestId('rating-block')).toBeNull();
        expect(queryByTestId('reveal-plan-cta')).toBeNull();
        // Título/subtítulo não celebram uma falha (ADR 0007, achado Frida, #280).
        expect(queryByTestId('reveal-title')).toBeNull();
        expect(queryByTestId('reveal-subtitle')).toBeNull();
        // "Refazer foto" é a saída do estado de erro — sempre disponível, não só o retry.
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

    // Os outros dois sítios de render vivos que a cerca antiga não alcançava: a linha de erro do
    // rating nível-set e a de cada tile do grid. Ambos são 429-áveis pelo mesmo @Throttle.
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
      // Mock não é reativo por si só — força um re-render pra refletir submitted=true.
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
      // Mock não é reativo por si só — força um re-render pra refletir submitted=true.
      await act(async () => {
        rerender(<CaptureRoute />);
      });

      expect(mockSubmit).toHaveBeenCalledWith('job-1', { expression: 'feliz', verdict: 'legal', tags: [] });
      expect(mockTrack).not.toHaveBeenCalledWith('rating_submitted', expect.anything());
    });
  });

  // ── #341 (cerca mecânica, spec-06 §13): "nenhuma interação de teclado na tela de espera".
  // A regra não é estética: durante a geração a imagem pode chegar no meio da digitação, e as
  // duas saídas seriam ruins (interromper quem digita, ou segurar o reveal esperando formulário).
  // Foi por isso que o nome do pet foi pra DEPOIS do reveal (§11.1), e a espera passou a admitir
  // só interação interrompível sem perda: tap, nunca teclado (§9.3). Contar TextInput na árvore
  // é o que faz a regra sobreviver a um refactor futuro.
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

  // ==========================================================================================
  // #371 · a captura era um BECO, com o agravante de chegar por `router.replace` no fim do
  // onboarding: não existe pilha, então nem um `back()` resolveria. Quem abrisse a câmera e
  // desistisse ficava preso numa tela que só termina concluindo.
  // ==========================================================================================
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

    // SEM pilha (o caso do funil): a saída tem que ser navegação deliberada, e `replace` — um
    // `push` deixaria a captura viva por baixo, que é o mesmo beco escondido.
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

    // CERCA nº 1 do laço — DIRETO: o resolvedor responde `/capture` quando há job em voo e nenhum
    // cartoon salvo. Obedecer faria o tutor tocar "sair" e continuar exatamente onde estava.
    it('nunca sai da captura PARA a captura — o laço direto vira welcome', async () => {
      mockResolveDestination.mockResolvedValue('/capture');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith('/onboarding');
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/capture');
    });

    // CERCA nº 2 do laço — DE UM PULO, e é a que o review adversarial pegou: a casa anônima
    // empilha `/capture` sozinha quando há job em voo. Sair para lá SEM avisar que isto é uma
    // saída devolveria o tutor à captura que ele acabou de abandonar. `skipResume` é o aviso.
    it('avisa a casa que esta chegada é saída, senão ela devolve o tutor pra captura', async () => {
      mockResolveDestination.mockResolvedValue('/anon-home');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      const [destination] = mockRouterReplace.mock.calls.at(-1) as [
        { pathname: string; params?: Record<string, string> },
      ];
      expect(destination.params?.skipResume).toBe('1');
    });

    // CERCA DA FRESCURA — o defeito nº 1 do review: o destino era resolvido na MONTAGEM e
    // congelava. Cenário medido: o tutor revela (o cartoon vai pro disco pela #339), toca
    // "Refazer foto" (o arquivo FICA lá) e sai. Com leitura velha ele cairia no welcome COM um
    // cartoon salvo, que é o "o app me esqueceu" que a #347 existe pra matar.
    it('lê o disco no TOQUE, não na montagem — cartoon que nasceu no meio da sessão conta', async () => {
      mockResolveDestination.mockResolvedValue('/onboarding');
      const { getByTestId } = await render(<CaptureRoute />);

      // O disco muda DEPOIS de a tela montar, como acontece quando o reveal salva o cartoon.
      mockResolveDestination.mockResolvedValue('/anon-home');
      await press(getByTestId('capture-exit'));

      expect(mockRouterReplace).toHaveBeenCalledWith({
        pathname: '/anon-home',
        params: { skipResume: '1' },
      });
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/onboarding');
    });

    // COM pilha (veio do Perfil pela #369 ou da casa anônima pelo #347): voltar é literalmente
    // voltar. Qualquer navegação "inteligente" aqui levaria o tutor a um lugar que ele não pediu —
    // e nem o disco é lido, porque não há decisão a tomar.
    it('com pilha, volta de onde veio em vez de inventar destino', async () => {
      mockCanGoBack.value = true;
      mockResolveDestination.mockResolvedValue('/anon-home');
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      expect(mockRouterBack).toHaveBeenCalled();
      expect(mockRouterReplace).not.toHaveBeenCalled();
      expect(mockResolveDestination).not.toHaveBeenCalled();
    });

    // #375: era "vai para o perfil". A aterrissagem pós-funil passou a ser a tab HOJE (decisão do
    // Paulo, 2026-07-22): Hoje é a casa e o loop de retenção; o Perfil é destino de CONSULTA, e
    // aterrissar nele ensina o tutor a voltar para uma tela que não pede que ele volte. O teste
    // não sumiu, mudou de destino junto com a regra — e a segunda asserção existe para pegar a
    // volta silenciosa do destino antigo, que é o defeito real ("por herança").
    it('autenticado sem pilha vai para o portão, não para o perfil nem para o funil (#375)', async () => {
      mockAuthState.user = { id: 'user-1' };
      const { getByTestId } = await render(<CaptureRoute />);

      await press(getByTestId('capture-exit'));

      // O portão, não `/daily-digest` direto: "autenticado" não implica "tem pet", e o órfão
      // cairia num digest sem `petId`, onde nenhum estado renderiza — a "casa sem morador" que o
      // comentário da exceção do seed usa como razão para não trocar AQUELE destino.
      expect(mockRouterReplace).toHaveBeenCalledWith('/');
      expect(mockRouterReplace).not.toHaveBeenCalledWith('/pet-profile');
    });

    // No reveal a tela já tem os próprios caminhos (compartilhar, salvar, conta). Um "sair" ali
    // competiria com o clímax do funil em vez de destravar alguém.
    it('some no reveal, onde o cartoon já existe e há saídas próprias', async () => {
      mockGenerationState.status = 'done';
      mockGenerationState.portraitUrl = 'http://x/heroi.png';
      const { queryByTestId } = await render(<CaptureRoute />);

      expect(queryByTestId('capture-exit')).toBeNull();
    });

    // O comentário do código AFIRMA que a saída fica de pé durante a geração (abandonar é seguro:
    // o job é retomado calado pela #339). Afirmação de comentário sem cerca é afirmação que
    // envelhece sozinha.
    it('fica de pé durante a geração — abandonar é seguro, o job é retomado calado', async () => {
      mockGenerationState.status = 'processing';
      mockGenerationState.portraitUrl = null;
      const { getByTestId } = await render(<CaptureRoute />);

      expect(getByTestId('capture-exit')).toBeTruthy();
    });

    // O defeito nº 3 do review: os estados degradados têm RETORNO PRÓPRIO de tela cheia, e a saída
    // vivia só no de baixo. É neles que desistir é mais provável — nas três paredes de cota o único
    // botão diz "voltar para a captura", que aponta para DENTRO.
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

  // #569 (cerca de layout): "Agora não" nascia colado em cima do título, cada um em seu próprio
  // container, sem `mb-*`/`gap`. Decisão do Paulo: saída na ESQUERDA, título CENTRALIZADO, na
  // MESMA linha — não resolvido com espaçamento vertical. A cerca prova o CONTRATO de layout
  // (um container de linha único com os dois, saída antes do título, título repartindo o espaço
  // restante e centralizado nele), não a mera presença das duas strings na árvore.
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

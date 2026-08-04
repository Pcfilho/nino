jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// #501: quem aterrissa na tab Hoje pelo funil (`replace`, #375) chega SEM PILHA — este é
// exatamente o caso que fazia o CTA do estado vazio desaparecer. Controlável por teste, default
// `false`, porque é o pior caso e o da primeira sessão.
const mockCanGoBack = { value: false };
const mockRouterBack = jest.fn();
const mockRouterPush = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    back: (...args: unknown[]) => mockRouterBack(...args),
    push: (...args: unknown[]) => mockRouterPush(...args),
    canGoBack: () => mockCanGoBack.value,
  },
  useLocalSearchParams: () => ({}),
}));

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'mock-token' }),
}));

import type { DailyDigest, Immunization, Medication, MedicationDose } from '@nino/shared';

const mockDigestData: { value: DailyDigest | undefined } = { value: undefined };
jest.mock('@/hooks/queries/useDailyDigest', () => ({
  useDailyDigest: () => ({ data: mockDigestData.value, isLoading: false, error: null }),
}));

const mockConfirmDoseMutation = { mutateAsync: jest.fn(async () => undefined), isPending: false };
const mockAgenda: { value: MedicationDose[] } = { value: [] };
const mockMedications: { value: Medication[] } = { value: [] };
jest.mock('@/hooks/queries/useMedications', () => ({
  useConfirmDose: () => mockConfirmDoseMutation,
  useMedicationAgenda: () => ({ data: mockAgenda.value, isLoading: false, error: null }),
  useMedications: () => ({ data: mockMedications.value, isLoading: false, error: null }),
}));

const mockImmunizations: { value: Immunization[] } = { value: [] };
jest.mock('@/hooks/queries/useImmunizations', () => ({
  useImmunizations: () => ({ data: mockImmunizations.value, isLoading: false, error: null }),
}));

jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => ({
    data: { id: 'pet-1', name: 'Thor', species: 'dog' },
    isLoading: false,
    error: null,
  }),
}));

const mockEvolution: { value: unknown } = { value: undefined };
jest.mock('@/hooks/queries/useNinoEvolution', () => ({
  useNinoEvolution: () => ({ data: mockEvolution.value, isLoading: false, error: null }),
}));

jest.mock('@/hooks/useNotifications', () => ({
  useNotifications: () => ({
    requestPermissions: jest.fn(async () => true),
    scheduleLocal: jest.fn(),
    scheduleLocalReminder: jest.fn(),
    cancelLocalReminder: jest.fn(),
  }),
}));

jest.mock('@/hooks/usePermissionWarmUp', () => ({
  usePermissionWarmUp: () => ({ visible: false, maybeShow: jest.fn(async () => false) }),
}));

jest.mock('@/lib/digest/reminders', () => ({
  isDailyDigestReminderEnabled: jest.fn(async () => false),
  enableDailyDigestReminder: jest.fn(async () => undefined),
  disableDailyDigestReminder: jest.fn(async () => undefined),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

import { fireEvent, render } from '@testing-library/react-native';

import '@/i18n';

import { DailyDigestScreen } from './index';

// Relógio congelado num horário de MANHÃ, e isso é requisito e não conveniência: a tela lê o
// relógio local em dois lugares (a saudação por período e a janela noturna que troca a copy do
// selo pela de "até amanhã", spec-08 §1). Sem congelar, metade destas asserções passaria de dia e
// quebraria depois das 22h — o tipo de teste que reprova a CI de madrugada e ninguém reproduz.
const NOW = new Date(2026, 6, 29, 9, 0, 0);
const at = (hour: number, minute = 0) => new Date(2026, 6, 29, hour, minute).toISOString();

const medicationItem = (overrides: Partial<{ id: string; scheduledAt: string }> = {}) =>
  ({
    id: overrides.id ?? 'medication:med-1',
    kind: 'medication' as const,
    medicationId: '018f47e2-7d9a-7f21-a506-4b6be6f27abe',
    medicationName: 'Apoquel',
    dosage: '16mg',
    scheduledAt: overrides.scheduledAt ?? at(8, 30),
  });

const digest = (state: DailyDigest['state'], items: DailyDigest['items'] = []): DailyDigest => ({
  petId: '018f47e2-7d9a-7f21-a506-4b6be6f27abf',
  date: '2026-07-29',
  state,
  items,
});

beforeAll(() => {
  jest.useFakeTimers({
    // Só a `Date` é falsa. Falsear os timers de verdade travaria o React Query e as animações de
    // entrada do palco, que rodam com timer real neste ambiente.
    doNotFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'setImmediate',
      'clearImmediate',
      'nextTick',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'performance',
      'hrtime',
    ],
  });
  jest.setSystemTime(NOW);
});

afterAll(() => {
  jest.useRealTimers();
});

beforeEach(() => {
  mockCanGoBack.value = false;
  mockRouterBack.mockClear();
  mockRouterPush.mockClear();
  mockTrack.mockClear();
  mockConfirmDoseMutation.mutateAsync.mockClear();
  mockDigestData.value = digest('empty');
  mockAgenda.value = [];
  mockMedications.value = [];
  mockImmunizations.value = [];
  mockEvolution.value = undefined;
});

// #501: origem — critério de aceite nº4 da #375, verificado e não presumido. A entrevista do
// Nino (`useInterviewPersistence`) deliberadamente não persiste peso/vacina (registro clínico
// falso), então o digest do dia 1 chega `empty` — e é exatamente quando quem aterrissa pelo
// funil NÃO TEM PILHA (`replace`, #375). O estado vazio tinha dois defeitos: o CTA sumia
// (`router.canGoBack()`) e, quando aparecia, `router.back()` contradizia o próprio rótulo
// ("Voltar ao perfil") ao devolver para onde o tutor veio, não para o perfil.
describe('DailyDigestScreen — estado vazio no dia 1 (#501)', () => {
  it('mostra o CTA do estado vazio mesmo SEM pilha de navegação — o caso da primeira sessão', async () => {
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('daily-digest-empty-cta')).toBeTruthy();
  });

  it('o CTA leva ao perfil — o mesmo destino que o corpo do estado vazio promete ("cadastre um cuidado no perfil")', async () => {
    const { getByTestId } = await render(<DailyDigestScreen />);

    fireEvent.press(getByTestId('daily-digest-empty-cta'));

    expect(mockRouterPush).toHaveBeenCalledWith('/pet-profile');
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('o CTA continua levando ao perfil quando HÁ pilha — não regride o caso em que existia', async () => {
    mockCanGoBack.value = true;
    const { getByTestId } = await render(<DailyDigestScreen />);

    fireEvent.press(getByTestId('daily-digest-empty-cta'));

    expect(mockRouterPush).toHaveBeenCalledWith('/pet-profile');
    expect(mockRouterBack).not.toHaveBeenCalled();
  });

  it('o vazio não mostra vínculo nem selo: sem cuidado configurado não há prêmio a dar', async () => {
    const { queryByTestId } = await render(<DailyDigestScreen />);

    expect(queryByTestId('nino-bond-card')).toBeNull();
    expect(queryByTestId('daily-digest-seal')).toBeNull();
  });
});

describe('DailyDigestScreen — a saudação substitui o título estático (spec-11 §3)', () => {
  it('abre com o período do dia e o fato do dia, em todos os estados', async () => {
    mockDigestData.value = digest('pending', [medicationItem()]);
    const { getByText, getByTestId } = await render(<DailyDigestScreen />);

    expect(getByText('Bom dia')).toBeTruthy();
    expect(getByTestId('daily-digest-greeting-fact')).toHaveTextContent(
      'Tem 1 cuidado esperando hoje.'
    );
  });

  it('no all-done o fato é pet-cêntrico e usa o nome, nunca "seu pet"', async () => {
    mockDigestData.value = digest('complete');
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('daily-digest-greeting-fact')).toHaveTextContent(
      'O Thor está com tudo em dia 🧡'
    );
  });
});

// A regra dura do brief: item se completa em UM TOQUE, sem navegar. Ela morre em silêncio se
// alguém trocar o botão por um chevron "para padronizar com as outras linhas" — nada no tipo,
// no lint ou no diff acusaria, e a tela continuaria bonita.
describe('DailyDigestScreen — com pendências: um toque confirma, sem navegar', () => {
  it('confirmar a dose chama a mutation com o horário agendado e NÃO navega para lugar nenhum', async () => {
    const item = medicationItem();
    mockDigestData.value = digest('pending', [item]);
    const { getByTestId } = await render(<DailyDigestScreen />);

    fireEvent.press(getByTestId(`daily-digest-complete-${item.medicationId}`));

    expect(mockConfirmDoseMutation.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        medicationId: item.medicationId,
        input: expect.objectContaining({ scheduledAt: item.scheduledAt, status: 'given' }),
      })
    );
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it('a dose atrasada há mais de 2h ganha o chip de saliência médica (ADR 0007 regra 2)', async () => {
    const item = medicationItem({ scheduledAt: at(6, 0) });
    mockDigestData.value = digest('pending', [item]);
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId(`daily-digest-late-${item.medicationId}`)).toHaveTextContent(
      'Esperando desde as 06:00'
    );
  });

  it('a dose ainda dentro da janela de 2h não ganha chip nenhum: atraso é fato, não decoração', async () => {
    const item = medicationItem({ scheduledAt: at(8, 30) });
    mockDigestData.value = digest('pending', [item]);
    const { queryByTestId } = await render(<DailyDigestScreen />);

    expect(queryByTestId(`daily-digest-late-${item.medicationId}`)).toBeNull();
  });

  it('vacina e peso são atalho para a superfície dona: eles não se confirmam aqui', async () => {
    mockDigestData.value = digest('pending', [
      {
        id: 'immunization:imm-1',
        kind: 'immunization',
        immunizationId: '018f47e2-7d9a-7f21-a506-4b6be6f27ac0',
        name: 'V10',
        nextDueAt: '2026-08-02',
        status: 'due_soon',
      },
    ]);
    const { getByTestId } = await render(<DailyDigestScreen />);

    fireEvent.press(getByTestId('daily-digest-open-immunization'));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/vaccinations',
      params: { petId: 'pet-1' },
    });
  });
});

// spec-11 §1: all-done é PRÊMIO, não lista vazia. O defeito que esta issue existe para matar era
// um card branco de duas linhas com dois terços de tela nua.
describe('DailyDigestScreen — tudo em dia é o estado-prêmio (spec-11)', () => {
  beforeEach(() => {
    mockDigestData.value = digest('complete');
    mockEvolution.value = {
      petId: 'pet-1',
      careCount: 3,
      milestone: 1,
      nextMilestone: 7,
      expression: 'happy',
      paused: false,
      latestCareType: 'medication_dose_given',
      latestCareAt: at(8, 0),
    };
  });

  it('monta o palco inteiro: vínculo, selo e descoberta do dia', async () => {
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('nino-bond-card')).toBeTruthy();
    expect(getByTestId('daily-digest-seal')).toBeTruthy();
    expect(getByTestId('daily-digest-discovery')).toBeTruthy();
  });

  it('o selo conta os cuidados do dia com plural de verdade (#248)', async () => {
    mockAgenda.value = [
      { status: 'given' } as MedicationDose,
      { status: 'given' } as MedicationDose,
      { status: 'missed' } as MedicationDose,
    ];
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('daily-digest-seal-count')).toHaveTextContent('2 cuidados confirmados hoje');
  });

  it('um cuidado só usa a forma singular', async () => {
    mockAgenda.value = [{ status: 'given' } as MedicationDose];
    const { getByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('daily-digest-seal-count')).toHaveTextContent('1 cuidado confirmado hoje');
  });

  it('dia sem nada agendado troca a contagem pela variante "dia livre", nunca por "0 cuidados"', async () => {
    const { getByText, queryByTestId } = await render(<DailyDigestScreen />);

    expect(getByText('Dia livre, só carinho 🧡')).toBeTruthy();
    expect(queryByTestId('daily-digest-seal-count')).toBeNull();
  });

  it('o próximo cuidado é o item futuro MAIS PRÓXIMO, e é atalho para a superfície dona', async () => {
    mockMedications.value = [
      {
        id: '018f47e2-7d9a-7f21-a506-4b6be6f27ac1',
        petId: 'pet-1',
        name: 'Apoquel',
        dosage: '16mg',
        times: ['08:00'],
        startsAt: '2026-07-01',
        endsAt: null,
        instructions: null,
        active: true,
        createdAt: at(0),
        updatedAt: at(0),
      } as Medication,
    ];
    mockImmunizations.value = [
      { id: 'imm-1', name: 'V10', nextDueAt: '2026-08-10' } as Immunization,
    ];
    const { getByTestId } = await render(<DailyDigestScreen />);

    // A dose de amanhã às 08:00 vence a vacina de 12 dias — e o card mostra o fato, não a tarefa.
    expect(getByTestId('daily-digest-next-care-fact')).toHaveTextContent(
      'Apoquel · amanhã às 08:00'
    );

    fireEvent.press(getByTestId('daily-digest-next-care'));
    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/medications',
      params: { petId: 'pet-1' },
    });
  });

  it('sem nada futuro, o card de próximo cuidado some — sem placeholder', async () => {
    const { queryByTestId } = await render(<DailyDigestScreen />);

    expect(queryByTestId('daily-digest-next-care')).toBeNull();
  });

  // Texto cravado de propósito: ele prova as três coisas de uma vez — a curiosidade é a do
  // CACHORRO (o gato tem outro lote), interpola o nome, e a rotação é determinística pelo dia do
  // ano (29/07 sempre cai no mesmo índice). Aleatoriedade aqui trocaria o card a cada re-render.
  it('a descoberta do dia é espécie-aware, interpola o nome e roda por dia do ano', async () => {
    const { getByTestId, queryByTestId } = await render(<DailyDigestScreen />);

    expect(getByTestId('daily-digest-discovery-body')).toHaveTextContent(
      'Quando o Thor boceja perto de você, muitas vezes é contágio de calma. Cães pegam o nosso ritmo.'
    );
    // Sem mascote no card: o palco já tem o do vínculo (spec-11 §10).
    expect(queryByTestId('daily-digest-discovery-mascot')).toBeNull();
  });
});

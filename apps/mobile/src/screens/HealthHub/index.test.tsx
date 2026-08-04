jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  Stack: {
    Screen: (props: { options?: { title?: string } }) => {
      const { Text } = require('react-native');
      return <Text testID="stack-screen-options">{props.options?.title}</Text>;
    },
  },
}));

const mockProfileState: { data: unknown; isLoading: boolean } = {
  data: { id: 'pet-1', name: 'Bento' },
  isLoading: false,
};
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfile: () => mockProfileState,
}));

// Uma query por seção, cada uma MUTÁVEL: o hub da spec-12 existe para mostrar estados diferentes
// na mesma tela, e mock congelado apagaria justamente a dependência sob teste
// (docs/agents/cercas-de-teste.md). `data: undefined` é o estado de carga real do React Query.
type MockQuery = { data: unknown[] | undefined; error: unknown };
const mockImmunizations: MockQuery = { data: [], error: null };
const mockMedications: MockQuery = { data: [], error: null };
const mockAgenda: MockQuery = { data: [], error: null };
const mockWeights: MockQuery = { data: [], error: null };
const mockDiets: MockQuery = { data: [], error: null };
const mockRecords: MockQuery = { data: [], error: null };

jest.mock('@/hooks/queries/useImmunizations', () => ({
  useImmunizations: () => mockImmunizations,
}));
jest.mock('@/hooks/queries/useMedications', () => ({
  useMedications: () => mockMedications,
  useMedicationAgenda: () => mockAgenda,
}));
jest.mock('@/hooks/queries/useWeights', () => ({ useWeights: () => mockWeights }));
jest.mock('@/hooks/queries/useDiets', () => ({ useDiets: () => mockDiets }));
jest.mock('@/hooks/queries/useMedicalRecords', () => ({ useMedicalRecords: () => mockRecords }));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { fireEvent, render } from '@testing-library/react-native';

import '@/i18n';

import { HealthHubScreen } from './index';

const activeMedication = {
  id: 'medication-1',
  name: 'Apoquel',
  dosage: '1 comprimido',
  times: ['18:00'],
  startsAt: '2026-07-01',
  endsAt: null,
  active: true,
};

function resetMocks() {
  mockPush.mockClear();
  mockTrack.mockClear();
  mockProfileState.data = { id: 'pet-1', name: 'Bento' };
  mockProfileState.isLoading = false;
  for (const query of [
    mockImmunizations,
    mockMedications,
    mockAgenda,
    mockWeights,
    mockDiets,
    mockRecords,
  ]) {
    query.data = [];
    query.error = null;
  }
}

describe('HealthHubScreen (#227 — aba Saúde, hub de vacina/medicação/peso/dieta/histórico)', () => {
  beforeEach(resetMocks);

  it('renderiza os 5 itens do hub e dispara analytics de visualização', async () => {
    const { getByTestId } = await render(<HealthHubScreen />);

    expect(getByTestId('health-hub-vaccinations')).toBeTruthy();
    expect(getByTestId('health-hub-medications')).toBeTruthy();
    expect(getByTestId('health-hub-weights')).toBeTruthy();
    expect(getByTestId('health-hub-diets')).toBeTruthy();
    expect(getByTestId('health-hub-medical-history')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('health_hub_viewed');
  });

  it('cada item navega pra tela correspondente com o petId corrente', async () => {
    const { getByTestId } = await render(<HealthHubScreen />);

    await fireEvent.press(getByTestId('health-hub-vaccinations'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/vaccinations', params: { petId: 'pet-1' } });

    await fireEvent.press(getByTestId('health-hub-medications'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/medications', params: { petId: 'pet-1' } });

    await fireEvent.press(getByTestId('health-hub-weights'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/weights', params: { petId: 'pet-1' } });

    await fireEvent.press(getByTestId('health-hub-diets'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/diets', params: { petId: 'pet-1' } });

    await fireEvent.press(getByTestId('health-hub-medical-history'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/medical-history',
      params: { petId: 'pet-1' },
    });
  });
});

// spec-12 §1/§2: o hub deixou de ser MENU (cinco `Card` cujo conteúdo inteiro era um
// `Button variant="secondary"`) e virou DASHBOARD. Reverta `index.tsx` para a versão de cinco
// botões e as três cercas abaixo caem juntas: a primeira porque o card volta a não ser o alvo, a
// segunda porque não existe status nenhum a ler, a terceira porque o contêiner duplo volta.
describe('HealthHubScreen (spec-12 — de menu a dashboard)', () => {
  beforeEach(resetMocks);

  it('o card INTEIRO é o alvo: um botão por seção, sem pílula dentro do card', async () => {
    mockImmunizations.data = [
      { id: 'imm-1', name: 'Antirrábica', status: 'up_to_date', nextDueAt: null },
    ];

    const screen = await render(<HealthHubScreen />);

    // Um alvo por seção, e o rótulo acessível do alvo carrega o STATUS junto com o título (§6).
    // Com o `Button variant="secondary"` de volta DENTRO de cada `Card`, a contagem continuaria
    // cinco — mas o alvo passaria a ser a pílula, cujo rótulo é só o título.
    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(screen.getByLabelText('Carteira de vacinação, 1 vacina · em dia')).toBeTruthy();
    expect(screen.queryByTestId('health-hub-vaccinations-cta')).toBeNull();
    expect(screen.queryByTestId('health-hub-medications-cta')).toBeNull();
  });

  it('responde "está tudo em dia?" sem navegar: pendência, em dia e vazio na mesma tela', async () => {
    // Vacina vencida (pendência) · peso registrado hoje (fato) · plano ativo (em dia) ·
    // medicação e histórico vazios (convite).
    mockImmunizations.data = [
      {
        id: 'imm-1',
        name: 'Antirrábica',
        status: 'overdue',
        nextDueAt: '2026-01-10',
        coreVaccineKey: 'rabies',
      },
    ];
    mockWeights.data = [{ id: 'w1', weightKg: 4.2, measuredAt: isoToday() }];
    mockDiets.data = [{ id: 'diet-1', mealsPerDay: 2, active: true }];

    const screen = await render(<HealthHubScreen />);

    expect(screen.getByText('Antirrábica está vencida')).toBeTruthy();
    expect(screen.getByText('4.2 kg · hoje')).toBeTruthy();
    expect(screen.getByText('Plano ativo · 2 refeições por dia')).toBeTruthy();
    // Vazio de remédio é boa notícia, nunca "Nenhum registro ainda" (spec-03 §3, ADR 0007).
    expect(screen.getByText('Nenhum remédio ativo 🌿')).toBeTruthy();
    expect(screen.getByText('Consultas e exames num só lugar')).toBeTruthy();
  });

  it('dose pendente com horário passado vence o "em dia" na precedência da seção', async () => {
    mockMedications.data = [activeMedication];
    mockAgenda.data = [
      {
        medicationId: 'medication-1',
        scheduledAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        status: 'pending',
      },
      {
        medicationId: 'medication-1',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        status: 'pending',
      },
    ];

    const screen = await render(<HealthHubScreen />);

    expect(screen.getByText(/esperando$/)).toBeTruthy();
    expect(screen.queryByText(/próxima às/)).toBeNull();
  });

  it('carrega sem apagar: o status vira shimmer de 1 linha, e o título e a navegação ficam', async () => {
    mockWeights.data = undefined;

    const screen = await render(<HealthHubScreen />);

    expect(screen.getByTestId('health-hub-weights-status-loading')).toBeTruthy();
    expect(screen.queryByTestId('health-hub-weights-status')).toBeNull();
    expect(screen.getByText('Curva de peso')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('health-hub-weights'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/weights', params: { petId: 'pet-1' } });
  });

  it('erro de fetch omite o status sem quebrar a navegação (spec-12 §5)', async () => {
    mockRecords.data = undefined;
    mockRecords.error = new Error('offline');

    const screen = await render(<HealthHubScreen />);

    expect(screen.queryByTestId('health-hub-medical-history-status')).toBeNull();
    expect(screen.queryByTestId('health-hub-medical-history-status-loading')).toBeNull();

    await fireEvent.press(screen.getByTestId('health-hub-medical-history'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/medical-history',
      params: { petId: 'pet-1' },
    });
  });
});

function isoToday() {
  const date = new Date();
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

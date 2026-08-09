jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'mock-token' }),
}));

const mockDietsQuery: { data: unknown[]; isLoading: boolean; error: unknown } = {
  data: [],
  isLoading: false,
  error: null,
};
const mockMutation = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useDiets', () => ({
  useDiets: () => mockDietsQuery,
  useDietReminderFlag: () => ({ data: false, isPending: false }),
  useCreateDiet: () => mockMutation,
  useUpdateDiet: () => mockMutation,
  useDeleteDiet: () => mockMutation,
  hasDietReminders: async () => false,
}));

jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: () => ({ data: null, isLoading: false, error: null }),
}));

import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { DietPlanScreen } from './index';

function findNode(tree: unknown, type: string): { props: Record<string, unknown> } | null {
  const nodes = Array.isArray(tree) ? tree : [tree];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const candidate = node as { type?: string; children?: unknown; props?: Record<string, unknown> };
    if (candidate.type === type) return candidate as { props: Record<string, unknown> };
    if (candidate.children) {
      const found = findNode(candidate.children, type);
      if (found) return found;
    }
  }
  return null;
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

const plan = {
  id: 'diet-1',
  petId: 'pet-1',
  foodName: 'Ração seca premium',
  portionAmount: 120,
  portionUnit: 'g',
  mealsPerDay: 2,
  times: ['07:00', '19:00'],
  notes: null,
  active: true,
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
};

describe('DietPlanScreen (#187, retrofit do header nativo do #157)', () => {
  beforeEach(() => {
    mockDietsQuery.data = [];
    mockRouter.push.mockClear();
  });

  it('não declara título/back manuais — o header nativo é do _layout, não da tela (#373)', async () => {
    const { queryByTestId } = await render(<DietPlanScreen />);

    expect(queryByTestId('diet-plan-back')).toBeNull();
  });

  it('ScrollView usa contentInsetAdjustmentBehavior="automatic" — mesmo padrão do resto do quarteto (#186)', async () => {
    const { toJSON } = await render(<DietPlanScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
  });

  it('renderiza o subtítulo e o CTA de adicionar plano normalmente', async () => {
    const { getByText, getByTestId } = await render(<DietPlanScreen />);

    expect(getByText('Registre a rotina informada por você ou pelo veterinário, sem cálculo automático.')).toBeTruthy();
    expect(getByTestId('diet-empty-cta')).toBeTruthy();
  });
});

describe('DietPlanScreen (#404 regra 1, a lista voltou a ser só lista)', () => {
  beforeEach(() => {
    mockDietsQuery.data = [];
    mockRouter.push.mockClear();
    mockMutation.mutateAsync.mockClear();
  });

  it('nem depois de tocar no CTA do estado vazio a lista mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<DietPlanScreen />);

    await fireEvent.press(screen.getByTestId('diet-empty-cta'));

    expect(screen.queryByTestId('diet-form')).toBeNull();
    expect(screen.queryByTestId('diet-food-input')).toBeNull();
    expect(screen.queryByTestId('diet-save')).toBeNull();
    expect(screen.queryByTestId('diet-cancel')).toBeNull();
    expect(screen.queryByTestId('diet-reminders-toggle')).toBeNull();
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
  });

  it('nem depois de tocar em "Adicionar plano" com a lista cheia: o mesmo vale pela segunda afordância', async () => {
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanScreen />);
    await fireEvent.press(screen.getByTestId('diet-add'));

    expect(screen.queryByTestId('diet-form')).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/diet-plan',
      params: { petId: 'pet-1' },
    });
  });

  it('a lista continua visível depois do toque — ela não é mais trocada pelo formulário', async () => {
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanScreen />);
    await fireEvent.press(screen.getByTestId('diet-add'));

    expect(screen.getByTestId('diet-plan-diet-1')).toBeTruthy();
  });

  it('editar um plano empurra a MESMA rota com o id — o plano não viaja serializado', async () => {
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanScreen />);
    await fireEvent.press(screen.getByTestId('diet-edit-diet-1'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/diet-plan',
      params: { petId: 'pet-1', id: 'diet-1' },
    });
  });

  it('o CTA do estado vazio empurra a rota, não abre form no lugar da lista', async () => {
    const screen = await render(<DietPlanScreen />);
    await fireEvent.press(screen.getByTestId('diet-empty-cta'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/diet-plan',
      params: { petId: 'pet-1' },
    });
  });

  it('excluir continua na lista (é ação de linha, não de formulário)', async () => {
    mockDietsQuery.data = [plan];

    const screen = await render(<DietPlanScreen />);
    await fireEvent.press(screen.getByTestId('diet-delete-diet-1'));

    expect(mockMutation.mutateAsync).toHaveBeenCalledWith('diet-1');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

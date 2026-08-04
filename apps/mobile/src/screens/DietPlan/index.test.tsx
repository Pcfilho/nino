jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o
// `jest.mock` acima dos imports, então uma referência a um `const` do módulo de teste é lida antes
// de existir e o mock entrega `router: undefined`. Recuperamos as mesmas funções pelo import.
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
// As mutações de escrita e a leitura de disco do interruptor continuam mockadas de propósito, mesmo
// a lista não usando nenhuma delas depois do #404 (regra 1): é o que mantém a cerca abaixo PROVÁVEL
// por reversão de UM arquivo. Sem elas, devolver o formulário a esta tela derruba a suíte com
// "useCreateDiet is not a function" — vermelho pelo motivo errado, que não prova que a lista voltou
// a ser só lista. Mesma escolha do piloto em `MedicalHistory/index.test.tsx`.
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

// Acha o primeiro nó de um tipo na árvore de `toJSON()` — usado pra inspecionar props de
// componentes nativos (ex.: ScrollView) sem depender de UNSAFE_getByType (removido no RNTL v14).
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

// Conta nós de um tipo nativo na árvore de `toJSON()` — mesmo helper duplicado em
// `WeightCurve/index.test.tsx` e `DateField.test.tsx` (RNTL v14 removeu UNSAFE_queryAllByType,
// não há test-utils compartilhado no repo).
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

  // #373: o header (headerLargeTitle + title) saiu do componente e virou responsabilidade de
  // `(tabs)/(health)/_layout.tsx` — a tela não declara mais o próprio `<Stack.Screen>`, então
  // este teste só confirma que ela não reintroduziu título/back manuais no lugar.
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
    // Lista vazia (mock padrão): o CTA "Adicionar plano" vive no EmptyState (spec-03/#230),
    // não no botão solto — evita 2 pílulas laranja na mesma tela vazia.
    expect(getByTestId('diet-empty-cta')).toBeTruthy();
  });
});

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH): o formulário saiu daqui e virou a rota
// `/diet-plan`. Esta é a tela cuja semente tem uma metade ASSÍNCRONA (o interruptor de lembretes,
// lido do disco): antes, o `edit()` da lista era `async` e fazia `await hasDietReminders(...)` antes
// de mostrar o form. Agora a lista só empurra a rota, e é a rota que espera as duas metades.
//
// A metade "a rota existe e renderiza" está em `src/__tests__/formulario-em-rota-propria.test.tsx`
// e em `src/screens/DietPlanForm/index.test.tsx` (as regras 2 a 8, que vieram junto).
describe('DietPlanScreen (#404 regra 1, a lista voltou a ser só lista)', () => {
  beforeEach(() => {
    mockDietsQuery.data = [];
    mockRouter.push.mockClear();
    mockMutation.mutateAsync.mockClear();
  });

  // A asserção é DEPOIS do toque no CTA, e isso não é detalhe: com o `showForm` de volta, um teste
  // que só renderiza a lista PASSA — `showForm` nasce `false` e o form só aparece no segundo render.
  // Cerca vacuamente verde é o defeito que a #371 documentou.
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

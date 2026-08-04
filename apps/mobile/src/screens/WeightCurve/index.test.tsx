jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o
// `jest.mock` acima dos imports, então uma referência a um `const` do módulo de teste é lida antes
// de existir e o mock entrega `router: undefined` (medido aqui: "Cannot read properties of
// undefined (reading 'push')"). Recuperamos as mesmas funções pelo próprio import.
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
  Stack: { Screen: () => null },
}));

// #248 (varredura): mesmo padrão de plural quebrado do card de vínculo, aqui em
// "Curva com {{count}} registros de peso" com count=1.
// #232: `entry.measuredAt` ("2026-07-20") ia cru pro texto da tela, sem formatação.
// `mockEntries` troca por teste e serve aos dois.
let mockEntries: { id: string; weightKg: number; measuredAt: string; notes: string | null }[] = [];

jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: () => ({ data: { name: 'Mel', species: 'dog', sizeCategory: null }, isLoading: false, error: null }),
}));

const mockCreate = { mutateAsync: jest.fn(), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(), isPending: false, error: null };
jest.mock('@/hooks/queries/useWeights', () => ({
  useWeights: () => ({ data: mockEntries, isLoading: false, error: null }),
  useCreateWeight: () => mockCreate,
  useUpdateWeight: () => mockUpdate,
  useDeleteWeight: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { WeightCurveScreen } from './index';

// Conta nós de um tipo nativo na árvore de `toJSON()` — o RNTL v14 removeu UNSAFE_queryAllByType
// (mesmo helper de `src/__tests__/capture.test.tsx`, duplicado aqui por não haver test-utils
// compartilhado no repo).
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

describe('WeightCurveScreen (#248, plural do rótulo do gráfico)', () => {
  it('1 registro usa a forma singular: "1 registro de peso"', async () => {
    mockEntries = [{ id: 'w1', weightKg: 4.2, measuredAt: '2026-07-01', notes: null }];

    const screen = await render(<WeightCurveScreen />);

    expect(screen.getByLabelText('Curva com 1 registro de peso')).toBeTruthy();
  });

  it('2 registros usa a forma plural: "2 registros de peso"', async () => {
    mockEntries = [
      { id: 'w1', weightKg: 4.2, measuredAt: '2026-07-01', notes: null },
      { id: 'w2', weightKg: 4.4, measuredAt: '2026-07-10', notes: null },
    ];

    const screen = await render(<WeightCurveScreen />);

    expect(screen.getByLabelText('Curva com 2 registros de peso')).toBeTruthy();
  });
});

describe('WeightCurveScreen (#232, data do registro não pode aparecer crua em ISO)', () => {
  it('formata a data do registro de peso em vez de mostrar o ISO cru', async () => {
    mockEntries = [{ id: 'w1', weightKg: 4.2, measuredAt: '2026-07-20', notes: null }];

    const screen = await render(<WeightCurveScreen />);

    // A data formatada (via toLocaleDateString, ancorada em UTC pra não escorregar de dia)
    // aparece no resumo do registro; o ISO cru nunca chega ao texto visível.
    expect(screen.queryByText(/2026-07-20/)).toBeNull();
    const expected = new Date('2026-07-20').toLocaleDateString(undefined, { timeZone: 'UTC' });
    expect(screen.getByText(`4.2 kg · ${expected}`)).toBeTruthy();
    // Mesma formatação no label de acessibilidade do ponto do gráfico.
    expect(screen.getByLabelText(`4.2 kg em ${expected}`)).toBeTruthy();
  });
});

// #404 (regra 1, decisão do Paulo de 26/07/2026 — PUSH): o formulário saiu daqui e virou a rota
// `/weight-entry`. Esta tela era o caso mais difícil das seis porque o form dela era PERMANENTE
// dentro da lista (não havia `showForm` para apagar): a composição inteira mudou.
//
// As duas asserções abaixo são a metade "não existe mais" da regra. A metade "a rota existe e
// renderiza" está em `src/__tests__/formulario-em-rota-propria.test.tsx` (renderiza o módulo de
// rota) e em `src/screens/WeightEntryForm/index.test.tsx` (as regras 2 a 8, que vieram junto).
describe('WeightCurveScreen (#404 regra 1, a lista voltou a ser só lista)', () => {
  beforeEach(() => {
    mockEntries = [{ id: 'w1', weightKg: 4.2, measuredAt: '2026-07-01', notes: null }];
    mockRouter.push.mockClear();
  });

  it('a lista sozinha não renderiza formulário nenhum: nem campos, nem salvar', async () => {
    const screen = await render(<WeightCurveScreen />);

    // Reverta `WeightCurve/index.tsx` (o form permanente volta pra dentro da lista) e as quatro
    // asserções caem juntas. A contagem de TextInput é a que não dá para satisfazer por acidente:
    // um form escondido atrás de um booleano ainda seria form na lista.
    expect(screen.queryByTestId('weight-entry-form')).toBeNull();
    expect(screen.queryByTestId('weight-value-input')).toBeNull();
    expect(screen.queryByTestId('weight-save')).toBeNull();
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
  });

  it('"registrar peso" empurra a rota própria com o petId, e não abre nada em estado local', async () => {
    const screen = await render(<WeightCurveScreen />);

    await fireEvent.press(screen.getByTestId('weight-add'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/weight-entry',
      params: { petId: 'pet-1' },
    });
    expect(screen.queryByTestId('weight-entry-form')).toBeNull();
  });

  it('editar um registro empurra a MESMA rota com o id — o registro não viaja serializado', async () => {
    const screen = await render(<WeightCurveScreen />);

    await fireEvent.press(screen.getByTestId('weight-edit-w1'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/weight-entry',
      params: { petId: 'pet-1', id: 'w1' },
    });
  });

  it('a lista vazia convida pela rota, não por um form logo abaixo', async () => {
    mockEntries = [];

    const screen = await render(<WeightCurveScreen />);
    await fireEvent.press(screen.getByTestId('weight-empty-cta'));

    expect(screen.getByTestId('weight-empty')).toBeTruthy();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/weight-entry',
      params: { petId: 'pet-1' },
    });
  });
});

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string } = { petId: 'pet-1' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

let mockEntries: { id: string; weightKg: number; measuredAt: string; notes: string | null }[] = [];
let mockLoading = false;
const mockCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUseWeights = jest.fn((_petId: string) => ({
  data: mockEntries,
  isLoading: mockLoading,
  error: null,
}));
jest.mock('@/hooks/queries/useWeights', () => ({
  useWeights: (petId: string) => mockUseWeights(petId),
  useCreateWeight: () => mockCreate,
  useUpdateWeight: () => mockUpdate,
  useDeleteWeight: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { WeightEntryFormScreen } from './index';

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

describe('WeightEntryFormScreen (#404, o formulário canônico agora em rota própria)', () => {
  beforeEach(() => {
    mockParams = { petId: 'pet-1' };
    mockEntries = [];
    mockLoading = false;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('regra 2 — a data não é TextInput de texto livre: só sobram peso e observações', async () => {
    const screen = await render(<WeightEntryFormScreen />);

    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(2);
    expect(screen.getByTestId('weight-date-input')).toBeTruthy();
  });

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<WeightEntryFormScreen />);

    const scroll = within(screen.getByTestId('weight-entry-scroll'));
    expect(scroll.getByTestId('weight-entry-form')).toBeTruthy();
    expect(scroll.queryByTestId('weight-save')).toBeNull();
    expect(screen.getByTestId('weight-save')).toBeTruthy();
  });

  it('regra 7 — peso fora da faixa do schema mostra erro no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<WeightEntryFormScreen />);

    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '999');
    await fireEvent.press(screen.getByTestId('weight-save'));

    const fieldError = screen.getByTestId('weight-value-input-error');
    expect(fieldError.props.children).toBe('Digite um peso válido, até 200 kg.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<WeightEntryFormScreen />);

    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '999');
    await fireEvent.press(screen.getByTestId('weight-save'));
    expect(screen.getByTestId('weight-value-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '12,5');
    expect(screen.queryByTestId('weight-value-input-error')).toBeNull();
  });

  it('regra 6/8 — peso válido salva com o schema aplicado e devolve pela pilha (back nativo)', async () => {
    const screen = await render(<WeightEntryFormScreen />);

    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '12,5');
    await fireEvent.press(screen.getByTestId('weight-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ weightKg: 12.5, notes: null })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

describe('WeightEntryFormScreen (#404 regra 1, o dado atravessa por id + cache)', () => {
  beforeEach(() => {
    mockEntries = [{ id: 'w1', weightKg: 4.2, measuredAt: '2026-07-01', notes: 'pesado em casa' }];
    mockLoading = false;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('com `id`, os campos nascem semeados do registro que a lista já tinha em cache', async () => {
    mockParams = { petId: 'pet-1', id: 'w1' };

    const screen = await render(<WeightEntryFormScreen />);

    expect(screen.getByTestId('weight-value-input').props.value).toBe('4.2');
    expect(screen.getByTestId('weight-notes-input').props.value).toBe('pesado em casa');
    expect(mockUseWeights).toHaveBeenCalledWith('pet-1');
  });

  it('com `id`, salvar ATUALIZA aquele registro em vez de criar outro', async () => {
    mockParams = { petId: 'pet-1', id: 'w1' };

    const screen = await render(<WeightEntryFormScreen />);
    await fireEvent.changeText(screen.getByTestId('weight-value-input'), '5');
    await fireEvent.press(screen.getByTestId('weight-save'));

    expect(mockUpdate.mutateAsync).toHaveBeenCalledWith({
      id: 'w1',
      input: expect.objectContaining({ weightKg: 5 }),
    });
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('sem `id`, os campos nascem vazios mesmo com registros no cache', async () => {
    mockParams = { petId: 'pet-1' };

    const screen = await render(<WeightEntryFormScreen />);

    expect(screen.getByTestId('weight-value-input').props.value).toBe('');
  });

  it('em cold start (cache vazio, query em voo) espera o registro em vez de montar vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'w1' };
    mockEntries = [];
    mockLoading = true;

    const screen = await render(<WeightEntryFormScreen />);

    expect(screen.getByTestId('weight-entry-loading')).toBeTruthy();
    expect(screen.queryByTestId('weight-entry-form')).toBeNull();
  });
});

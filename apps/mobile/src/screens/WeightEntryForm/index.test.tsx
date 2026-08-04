jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string } = { petId: 'pet-1' };
// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o `jest.mock`
// acima dos imports, então uma referência a um `const` do módulo de teste é lida antes de existir e
// o mock entrega `router: undefined` (medido aqui: "Cannot read properties of undefined (reading
// 'push')"). Recuperamos as mesmas funções pelo próprio import, abaixo.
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

// Conta nós de um tipo nativo na árvore de `toJSON()` — o RNTL v14 removeu UNSAFE_queryAllByType
// (mesmo helper de `WeightCurve/index.test.tsx`, duplicado por não haver test-utils no repo).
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

// #404 — as regras 2 a 8 vinham do piloto (#561) e MORAVAM na lista. Elas atravessaram para a rota
// própria com a regra 1, e este arquivo é a prova de que atravessaram inteiras. As regras 1 (a
// lista não hospeda mais nada) e a existência da rota são cercadas em
// `WeightCurve/index.test.tsx` e `src/__tests__/formulario-em-rota-propria.test.tsx`.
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

    // `weight-value-input-error` e não `weight-value-error`: o erro deixou de ser um `FieldError`
    // solto ao lado do campo e passou a ser a fatia de erro do próprio `TextField`
    // (`padroes-de-tela.md` §6), que deriva o testID do campo — a mesma regra que o `DateField` já
    // seguia. A cerca não afrouxou: além da mensagem, agora o campo inteiro ganha o perímetro de
    // atenção, e é o `TextField.test.tsx` que prende isso.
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

// A metade nova da regra 1 que NÃO existia quando o form morava na lista: como o dado atravessa a
// fronteira da rota. Só `petId`/`id` viajam; o registro sai do cache do React Query.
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

  // O formulário NÃO nasce antes do registro chegar. Semear por `useEffect` depois da montagem
  // sobrescreveria o que o tutor já digitou — num app de saúde, um peso errado registrado.
  it('em cold start (cache vazio, query em voo) espera o registro em vez de montar vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'w1' };
    mockEntries = [];
    mockLoading = true;

    const screen = await render(<WeightEntryFormScreen />);

    expect(screen.getByTestId('weight-entry-loading')).toBeTruthy();
    expect(screen.queryByTestId('weight-entry-form')).toBeNull();
  });
});

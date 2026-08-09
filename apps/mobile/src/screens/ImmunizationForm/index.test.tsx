jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string; coreVaccineKey?: string } = { petId: 'pet-1' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const mockList: { data: unknown[] | undefined; isLoading: boolean; error: unknown } = {
  data: [],
  isLoading: false,
  error: null,
};
const mockCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockRemove = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useImmunizations', () => ({
  useImmunizations: () => mockList,
  useCreateImmunization: () => mockCreate,
  useUpdateImmunization: () => mockUpdate,
  useDeleteImmunization: () => mockRemove,
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { ImmunizationFormScreen } from './index';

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

const rabiesRecord = {
  id: 'immunization-1',
  petId: 'pet-1',
  kind: 'vaccine' as const,
  coreVaccineKey: 'rabies' as const,
  name: 'Antirrábica',
  product: 'Defensor',
  administeredAt: '2026-03-10',
  nextDueAt: null,
  reminderDaysBefore: 7,
  notes: null,
  status: 'up_to_date' as const,
  createdAt: '2026-03-10T00:00:00Z',
  updatedAt: '2026-03-10T00:00:00Z',
};

describe('ImmunizationFormScreen (#404 regra 1, o formulário da carteira em rota própria)', () => {
  beforeEach(() => {
    mockParams = { petId: 'pet-1' };
    mockList.data = [];
    mockList.isLoading = false;
    mockList.error = null;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
    mockRemove.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('sem params de semente, salva um registro novo e volta pela pilha (nenhum caminho de volta a construir)', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    await fireEvent.changeText(screen.getByTestId('vaccination-name-input'), 'Giardia');
    await fireEvent.press(screen.getByTestId('vaccination-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ name: 'Giardia', coreVaccineKey: null }),
      })
    );
    expect(mockUpdate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('com coreVaccineKey, o nome nasce da chave canônica (o nome NÃO viaja por param) e a chave vai pro registro', async () => {
    mockParams = { petId: 'pet-1', coreVaccineKey: 'dog_polyvalent' };

    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.getByTestId('vaccination-name-input').props.value).toBe(
      'Polivalente (núcleo CDV/CAV/CPV-2)'
    );

    await fireEvent(screen.getByTestId('vaccination-administered-input'), 'change', {
      nativeEvent: { timestamp: new Date(2026, 6, 22).getTime() },
    });
    await fireEvent.press(screen.getByTestId('vaccination-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({
          coreVaccineKey: 'dog_polyvalent',
          name: 'Polivalente (núcleo CDV/CAV/CPV-2)',
          administeredAt: '2026-07-22',
        }),
      })
    );
  });

  it('com `id`, os campos nascem semeados do registro que a lista já tinha em cache, e salvar chama update', async () => {
    mockParams = { petId: 'pet-1', id: 'immunization-1' };
    mockList.data = [rabiesRecord];

    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.getByTestId('vaccination-name-input').props.value).toBe('Antirrábica');
    expect(screen.getByTestId('vaccination-product-input').props.value).toBe('Defensor');

    await fireEvent.press(screen.getByTestId('vaccination-save'));

    expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'immunization-1' })
    );
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('cold start com `id`: enquanto o registro não chegou, mostra spinner e NÃO monta o formulário', async () => {
    mockParams = { petId: 'pet-1', id: 'immunization-1' };
    mockList.data = undefined;
    mockList.isLoading = true;

    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.getByTestId('vaccination-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('vaccination-form')).toBeNull();
    expect(screen.queryByTestId('vaccination-name-input')).toBeNull();
  });

  it('`id` que não existe na carteira mostra erro de sistema (destructive), não um formulário vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'nao-existe' };
    mockList.data = [rabiesRecord];

    const screen = await render(<ImmunizationFormScreen />);

    const erro = screen.getByTestId('vaccination-form-not-found');
    expect(erro.props.className).toContain('destructive');
    expect(screen.queryByTestId('vaccination-form')).toBeNull();
  });

  it('coreVaccineKey inventado (deep link) não derruba a tela: cai em registro sem núcleo', async () => {
    mockParams = { petId: 'pet-1', coreVaccineKey: 'vacina-inventada' };

    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.getByTestId('vaccination-name-input').props.value).toBe('');
    await fireEvent.changeText(screen.getByTestId('vaccination-name-input'), 'Giardia');
    await fireEvent.press(screen.getByTestId('vaccination-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ coreVaccineKey: null }) })
    );
  });

  it('excluir o registro aberto volta pela pilha', async () => {
    mockParams = { petId: 'pet-1', id: 'immunization-1' };
    mockList.data = [rabiesRecord];

    const screen = await render(<ImmunizationFormScreen />);
    await fireEvent.press(screen.getByTestId('vaccination-delete-current'));

    expect(mockRemove.mutateAsync).toHaveBeenCalledWith('immunization-1');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('criar não oferece excluir: não existe registro para apagar', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.queryByTestId('vaccination-delete-current')).toBeNull();
  });
});

describe('ImmunizationFormScreen (#404, formulário canônico)', () => {
  beforeEach(() => {
    mockParams = { petId: 'pet-1' };
    mockList.data = [];
    mockList.isLoading = false;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
  });

  it('regra 2 — a data de aplicação não é mais um TextInput de texto livre', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(5);
    expect(screen.getByTestId('vaccination-administered-input')).toBeTruthy();
  });

  it('regra 7 — observações longas demais mostram erro inline no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    await fireEvent.changeText(screen.getByTestId('vaccination-name-input'), 'Giardia');
    await fireEvent.changeText(screen.getByTestId('vaccination-notes-input'), 'a'.repeat(1001));
    await fireEvent.press(screen.getByTestId('vaccination-save'));

    const fieldError = screen.getByTestId('vaccination-notes-input-error');
    expect(fieldError.props.children).toBe('As observações não podem passar de 1000 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    await fireEvent.changeText(screen.getByTestId('vaccination-name-input'), 'Giardia');
    await fireEvent.changeText(screen.getByTestId('vaccination-notes-input'), 'a'.repeat(1001));
    await fireEvent.press(screen.getByTestId('vaccination-save'));
    expect(screen.getByTestId('vaccination-notes-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('vaccination-notes-input'), 'ok');
    expect(screen.queryByTestId('vaccination-notes-input-error')).toBeNull();
  });

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    const scroll = within(screen.getByTestId('vaccination-form-scroll'));
    expect(scroll.getByTestId('vaccination-form')).toBeTruthy();
    expect(scroll.queryByTestId('vaccination-save')).toBeNull();
    expect(screen.getByTestId('vaccination-save')).toBeTruthy();
  });

  it('regra 6 — nome usa teclado com autoCapitalize "words", dias de lembrete usa teclado numérico', async () => {
    const screen = await render(<ImmunizationFormScreen />);

    expect(screen.getByTestId('vaccination-name-input').props.autoCapitalize).toBe('words');
    expect(screen.getByTestId('vaccination-reminder-days-input').props.keyboardType).toBe(
      'number-pad'
    );
  });
});

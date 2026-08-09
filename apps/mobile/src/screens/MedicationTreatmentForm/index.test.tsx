jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string } = { petId: 'pet-1' };
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

const mockList: { data: unknown[] | undefined; isLoading: boolean; error: unknown } = {
  data: [],
  isLoading: false,
  error: null,
};
const mockUseMedications = jest.fn(
  (_petId: string, _copy?: { title: string; body: string }) => mockList
);
const mockCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useMedications', () => ({
  useMedications: (petId: string, copy?: { title: string; body: string }) =>
    mockUseMedications(petId, copy),
  useCreateMedication: () => mockCreate,
  useUpdateMedication: () => mockUpdate,
  useDeleteMedication: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { MedicationTreatmentFormScreen } from './index';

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

const treatment = {
  id: 'medication-1',
  petId: 'pet-1',
  name: 'Amoxicilina',
  dosage: '250mg',
  times: ['08:00', '20:00'],
  startsAt: '2026-07-01',
  endsAt: null,
  instructions: 'Com comida',
  active: true,
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
};

function reset() {
  mockParams = { petId: 'pet-1' };
  mockList.data = [];
  mockList.isLoading = false;
  mockUseMedications.mockClear();
  mockCreate.mutateAsync.mockClear();
  mockUpdate.mutateAsync.mockClear();
  mockRouter.back.mockClear();
}

describe('MedicationTreatmentFormScreen (#404 regra 1, o formulário de tratamento em rota própria)', () => {
  beforeEach(reset);

  it('sem `id`, salva um tratamento novo e volta pela pilha (nenhum caminho de volta a construir)', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.press(screen.getByTestId('medication-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ name: 'Amoxicilina' }) })
    );
    expect(mockUpdate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('com `id`, os campos nascem semeados do tratamento que a agenda já tinha em cache, e salvar chama update', async () => {
    mockParams = { petId: 'pet-1', id: 'medication-1' };
    mockList.data = [treatment];

    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.getByTestId('medication-name-input').props.value).toBe('Amoxicilina');
    expect(screen.getByTestId('medication-dosage-input').props.value).toBe('250mg');
    expect(screen.getByTestId('medication-time-1')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('medication-save'));

    expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'medication-1' })
    );
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('cold start com `id`: enquanto o tratamento não chegou, mostra spinner e NÃO monta o formulário', async () => {
    mockParams = { petId: 'pet-1', id: 'medication-1' };
    mockList.data = undefined;
    mockList.isLoading = true;

    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.getByTestId('medication-form-loading')).toBeTruthy();
    expect(screen.queryByTestId('medication-form')).toBeNull();
    expect(screen.queryByTestId('medication-name-input')).toBeNull();
  });

  it('`id` que não existe na agenda mostra erro de sistema (destructive), não um formulário vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'nao-existe' };
    mockList.data = [treatment];

    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.getByTestId('medication-form-not-found').props.className).toContain('destructive');
    expect(screen.queryByTestId('medication-form')).toBeNull();
  });

  it('passa a MESMA copy genérica de lembrete que a agenda passa — a queryKey é compartilhada', async () => {
    await render(<MedicationTreatmentFormScreen />);

    expect(mockUseMedications).toHaveBeenCalledWith('pet-1', {
      title: 'Hora do cuidado',
      body: 'Tem um cuidado agendado. Quando der, confirme por aqui.',
    });
  });

  it('não arrasta a navegação de dia nem o warm-up de permissão para a rota do formulário', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.queryByTestId('medication-previous-day')).toBeNull();
    expect(screen.queryByTestId('medication-next-day')).toBeNull();
    expect(screen.queryByTestId('medication-enable-reminders')).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('MedicationTreatmentFormScreen (#249, herança: horário não nasce mais de texto livre)', () => {
  beforeEach(reset);

  it('o formulário de nova medicação não tem mais nenhum TextInput de horários', async () => {
    const { queryByTestId } = await render(<MedicationTreatmentFormScreen />);

    expect(queryByTestId('medication-times-input')).toBeNull();
  });
});

describe('MedicationTreatmentFormScreen (#404, formulário canônico)', () => {
  beforeEach(reset);

  it('regra 3 — abre com 1 linha de horário e nenhum botão de remover (piso de 1); a linha é TimeField, não TextInput', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    const row = screen.getByTestId('medication-time-0');
    expect(row.props.mode).toBe('time');
    expect(screen.queryByTestId('medication-time-1')).toBeNull();
    expect(screen.queryByTestId('medication-time-remove-0')).toBeNull();
  });

  it('regra 3 — "adicionar" soma linha (com valor default sem colidir); "remover" tira a linha certa sem embaralhar o resto', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.press(screen.getByTestId('medication-time-add'));
    expect(screen.getByTestId('medication-time-1')).toBeTruthy();
    expect(screen.getByTestId('medication-time-remove-0')).toBeTruthy();

    await fireEvent(screen.getByTestId('medication-time-1'), 'change', {
      nativeEvent: { timestamp: new Date(2026, 0, 1, 13, 30).getTime() },
    });
    await fireEvent.press(screen.getByTestId('medication-time-remove-0'));

    const remainingFirstRow = new Date(screen.getByTestId('medication-time-0').props.date as number);
    expect(remainingFirstRow.getHours()).toBe(13);
    expect(remainingFirstRow.getMinutes()).toBe(30);
    expect(screen.queryByTestId('medication-time-1')).toBeNull();
    expect(screen.queryByTestId('medication-time-remove-0')).toBeNull();
  });

  it('regra 3/8 — "adicionar" some no teto de 8 horários (amarração de `MEDICATION_TIMES_MAX`)', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    for (let i = 0; i < 7; i += 1) {
      await fireEvent.press(screen.getByTestId('medication-time-add'));
    }
    expect(screen.getByTestId('medication-time-7')).toBeTruthy();
    expect(screen.queryByTestId('medication-time-add')).toBeNull();
  });

  it('regra 3 — o horário escolhido no picker chega no submit', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent(screen.getByTestId('medication-time-0'), 'change', {
      nativeEvent: { timestamp: new Date(2026, 0, 1, 9, 15).getTime() },
    });
    await fireEvent.press(screen.getByTestId('medication-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ input: expect.objectContaining({ times: ['09:15'] }) })
    );
  });

  it('regra 3/8 — horário duplicado usa o pêssego de atenção (accent), nunca destructive, e NÃO salva', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.press(screen.getByTestId('medication-time-add'));

    await fireEvent(screen.getByTestId('medication-time-1'), 'change', {
      nativeEvent: { timestamp: new Date(2026, 0, 1, 8, 0).getTime() },
    });
    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.press(screen.getByTestId('medication-save'));

    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    const fieldError = screen.getByTestId('medication-times-error');
    expect(fieldError.props.children).toBe('Adicione de 1 a 8 horários, sem repetir.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
  });

  it('regra 2 — o início do tratamento não é mais um TextInput de texto livre', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(4);
    expect(screen.getByTestId('medication-start-input').props.mode).toBe('date');
  });

  it('regra 7 — orientações longas demais mostram erro inline no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.changeText(screen.getByTestId('medication-instructions-input'), 'a'.repeat(501));
    await fireEvent.press(screen.getByTestId('medication-save'));

    const fieldError = screen.getByTestId('medication-instructions-input-error');
    expect(fieldError.props.children).toBe('As orientações não podem passar de 500 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.changeText(screen.getByTestId('medication-instructions-input'), 'a'.repeat(501));
    await fireEvent.press(screen.getByTestId('medication-save'));
    expect(screen.getByTestId('medication-instructions-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('medication-instructions-input'), 'ok');
    expect(screen.queryByTestId('medication-instructions-input-error')).toBeNull();
  });

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    const scroll = within(screen.getByTestId('medication-form-scroll'));
    expect(scroll.getByTestId('medication-form')).toBeTruthy();
    expect(scroll.queryByTestId('medication-save')).toBeNull();
    expect(screen.getByTestId('medication-save')).toBeTruthy();
  });

  it('regra 6 — nome usa autoCapitalize "words", orientações usa multiline', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.getByTestId('medication-name-input').props.autoCapitalize).toBe('words');
    expect(screen.getByTestId('medication-instructions-input').props.multiline).toBe(true);
  });
});

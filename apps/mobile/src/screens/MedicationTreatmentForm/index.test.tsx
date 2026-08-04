jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

let mockParams: { petId?: string; id?: string } = { petId: 'pet-1' };
// As `jest.fn()` nascem DENTRO da fábrica de propósito: `babel-plugin-jest-hoist` sobe o
// `jest.mock` acima dos imports, então uma referência a um `const` do módulo de teste é lida antes
// de existir e o mock entrega `router: undefined`. Recuperamos as mesmas funções pelo import.
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

// O estado da query é MUTÁVEL de propósito (docs/agents/cercas-de-teste.md): o defeito que a regra
// 4 do padrão previne é TEMPORAL — "o formulário montou antes de o tratamento chegar". Um mock que
// devolvesse a lista pronta e imutável apagaria a janela de carregamento junto com o defeito.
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

// Conta nós de um tipo nativo na árvore de `toJSON()` — mesmo helper de `WeightCurve/index.test.tsx`
// e `DateField.test.tsx` (RNTL v14 removeu UNSAFE_queryAllByType, não há test-utils no repo).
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
    // Duas linhas de horário, porque o tratamento tem dois — a lista de linhas também é semente.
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

  // A rota compartilha a `queryKey` com a agenda (`useMedications`), então um cold start pode fazer
  // o FETCH acontecer aqui — e é o `reminderCopy` que decide se os lembretes de todos os tratamentos
  // são reagendados quando ele responde (`useMedications.ts`). Chamar sem a copy deixaria os
  // lembretes sem reagendar até o próximo fetch de verdade, sem sintoma nenhum na tela.
  it('passa a MESMA copy genérica de lembrete que a agenda passa — a queryKey é compartilhada', async () => {
    await render(<MedicationTreatmentFormScreen />);

    expect(mockUseMedications).toHaveBeenCalledWith('pet-1', {
      title: 'Hora do cuidado',
      body: 'Tem um cuidado agendado. Quando der, confirme por aqui.',
    });
  });

  // O escopo desta migração: SÓ o formulário virou rota. A navegação de dia é a lente da agenda de
  // doses e o warm-up de permissão liga os lembretes da agenda inteira — arrastar qualquer um dos
  // dois para cá daria ao formulário estado que ele não usa, e o warm-up ganharia uma segunda
  // origem para o mesmo `source: 'medication-calendar'` que o #578/#589 acabou de consertar.
  it('não arrasta a navegação de dia nem o warm-up de permissão para a rota do formulário', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    expect(screen.queryByTestId('medication-previous-day')).toBeNull();
    expect(screen.queryByTestId('medication-next-day')).toBeNull();
    expect(screen.queryByTestId('medication-enable-reminders')).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

// #249 → #404 (regra 3): a cerca original provava que o `TextInput` de horários não CONCATENAVA por
// nascer vazio. Essa prova morreu com o próprio campo — a regra 3 tira o texto livre de cena e
// substitui por uma LISTA de linhas com picker nativo. A classe do defeito deixa de existir por
// CONSTRUÇÃO: não há mais `onChangeText` de texto livre pra concatenar em cima.
describe('MedicationTreatmentFormScreen (#249, herança: horário não nasce mais de texto livre)', () => {
  beforeEach(reset);

  it('o formulário de nova medicação não tem mais nenhum TextInput de horários', async () => {
    const { queryByTestId } = await render(<MedicationTreatmentFormScreen />);

    expect(queryByTestId('medication-times-input')).toBeNull();
  });
});

// #404 (padrão canônico de formulário) — as cercas que moravam em `MedicationCalendar/index.test.tsx`
// e atravessaram com o formulário. Cada `it` prova UMA regra da issue pelo COMPORTAMENTO, não pela
// existência de um elemento qualquer.
describe('MedicationTreatmentFormScreen (#404, formulário canônico)', () => {
  beforeEach(reset);

  it('regra 3 — abre com 1 linha de horário e nenhum botão de remover (piso de 1); a linha é TimeField, não TextInput', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    const row = screen.getByTestId('medication-time-0');
    // Mesma prova de `TimeField.test.tsx`: só o widget nativo de VERDADE (RNDateTimePicker) tem
    // uma prop `mode` — um TextInput não tem. `mode="time"` confirma que é o `TimeField` (peça
    // irmã do `DateField`, não o mesmo componente com uma prop de modo).
    expect(row.props.mode).toBe('time');
    expect(screen.queryByTestId('medication-time-1')).toBeNull();
    expect(screen.queryByTestId('medication-time-remove-0')).toBeNull();
  });

  it('regra 3 — "adicionar" soma linha (com valor default sem colidir); "remover" tira a linha certa sem embaralhar o resto', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.press(screen.getByTestId('medication-time-add'));
    expect(screen.getByTestId('medication-time-1')).toBeTruthy();
    expect(screen.getByTestId('medication-time-remove-0')).toBeTruthy();

    // Muda a linha 1 pra um valor reconhecível e remove a linha 0 — se a remoção embaralhasse a
    // lista por posição em vez de por item, a linha 1 original perderia o valor que acabou de
    // ganhar, ou o índice 1 continuaria existindo (a lista não teria encolhido de verdade).
    await fireEvent(screen.getByTestId('medication-time-1'), 'change', {
      nativeEvent: { timestamp: new Date(2026, 0, 1, 13, 30).getTime() },
    });
    await fireEvent.press(screen.getByTestId('medication-time-remove-0'));

    // O `Picker` do iOS (`datetimepicker.ios.js`) NÃO repassa `value` pro componente nativo — ele
    // repassa `date` já em milissegundos (`dateToMilliseconds(value)`); é esse o prop que dá pra
    // ler de volta aqui.
    const remainingFirstRow = new Date(screen.getByTestId('medication-time-0').props.date as number);
    expect(remainingFirstRow.getHours()).toBe(13);
    expect(remainingFirstRow.getMinutes()).toBe(30);
    expect(screen.queryByTestId('medication-time-1')).toBeNull();
    // Piso de novo: só sobrou 1 linha, o botão de remover some outra vez.
    expect(screen.queryByTestId('medication-time-remove-0')).toBeNull();
  });

  it('regra 3/8 — "adicionar" some no teto de 8 horários (amarração de `MEDICATION_TIMES_MAX`)', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    // Já nasce com 1 linha (piso) — faltam 7 pra chegar em 8.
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

    // medication-time-0 nasce em '08:00'; força medication-time-1 pro MESMO horário — mesmo
    // formato de evento cru do SO usado em `TimeField.test.tsx` (nativeEvent.timestamp).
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

    // Reverta `startsAt` pro TextInput antigo e esta conta sobe pra 5 (nome, dose, início,
    // término, orientações) — a cerca não afirma "existe um campo de início", afirma que ele
    // não é MAIS um TextInput. `endsAt` (opcional) segue TextInput por DECISÃO DO DONO de
    // 26/07/2026 — mesma decisão do `nextDueAt` em VaccinationWallet.
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(4);
    expect(screen.getByTestId('medication-start-input').props.mode).toBe('date');
  });

  it('regra 7 — orientações longas demais mostram erro inline no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medication-name-input'), 'Amoxicilina');
    await fireEvent.changeText(screen.getByTestId('medication-dosage-input'), '250mg');
    await fireEvent.changeText(screen.getByTestId('medication-instructions-input'), 'a'.repeat(501));
    await fireEvent.press(screen.getByTestId('medication-save'));

    // `…-instructions-input-error` e não `…-instructions-error`: o erro deixou de ser um
    // `FieldError` solto ao lado do campo e passou a ser a fatia de erro do próprio `TextField`
    // (`padroes-de-tela.md` §6), que deriva o testID do campo. O erro de HORÁRIOS logo acima segue
    // `medication-times-error`: ele é do grupo de linhas, não de um campo de texto.
    const fieldError = screen.getByTestId('medication-instructions-input-error');
    expect(fieldError.props.children).toBe('As orientações não podem passar de 500 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<MedicationTreatmentFormScreen />);

    // "Salvar" fica desabilitado até nome/dose existirem — sem isso o toque nem chega em
    // `save()` e a tela nunca roda a validação que a cerca quer provar.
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

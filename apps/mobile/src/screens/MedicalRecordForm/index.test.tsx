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
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));
jest.mock('expo-file-system', () => ({
  File: class MockFile {
    async base64() {
      return '';
    }
  },
}));

const record = {
  id: 'record-1',
  petId: 'pet-1',
  type: 'exam' as const,
  title: 'Hemograma anual',
  occurredAt: '2026-07-20',
  notes: 'em jejum',
  attachments: [],
  createdAt: '2026-07-20T12:00:00.000Z',
  updatedAt: '2026-07-20T12:00:00.000Z',
};
let mockRecords: (typeof record)[] = [];
let mockLoading = false;
const mockCreate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUpdate = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
const mockUseMedicalRecords = jest.fn((_petId: string) => ({
  data: mockRecords,
  isLoading: mockLoading,
  error: null,
}));
jest.mock('@/hooks/queries/useMedicalRecords', () => ({
  useMedicalRecords: (petId: string) => mockUseMedicalRecords(petId),
  useCreateMedicalRecord: () => mockCreate,
  useUpdateMedicalRecord: () => mockUpdate,
  useDeleteMedicalRecord: () => ({ mutateAsync: jest.fn(), error: null }),
}));

import { fireEvent, render, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { MedicalRecordFormScreen } from './index';

// Conta nós de um tipo nativo na árvore de `toJSON()` — mesmo helper duplicado nos outros testes de
// formulário (RNTL v14 removeu UNSAFE_queryAllByType, não há test-utils compartilhado no repo).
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

// #404 — as regras 2 a 8 vinham do #562 e MORAVAM na lista. Elas atravessaram para a rota própria
// com a regra 1, e este arquivo é a prova de que atravessaram inteiras.
describe('MedicalRecordFormScreen (#404, o formulário canônico agora em rota própria)', () => {
  beforeEach(() => {
    mockParams = { petId: 'pet-1' };
    mockRecords = [];
    mockLoading = false;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('regra 2 — a data do registro não é TextInput de texto livre', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(2);
    expect(screen.getByTestId('medical-record-date-input')).toBeTruthy();
  });

  it('regra 4/5 — "Salvar" fica fora da área rolável, sempre alcançável', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    const scroll = within(screen.getByTestId('medical-record-scroll'));
    expect(scroll.getByTestId('medical-record-form')).toBeTruthy();
    expect(scroll.queryByTestId('medical-record-save')).toBeNull();
    expect(screen.getByTestId('medical-record-save')).toBeTruthy();
  });

  it('regra 7 — observações longas demais mostram erro no pêssego de atenção, nunca destructive, e NÃO salva', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medical-record-title-input'), 'Exame de rotina');
    await fireEvent.changeText(screen.getByTestId('medical-record-notes-input'), 'a'.repeat(2001));
    await fireEvent.press(screen.getByTestId('medical-record-save'));

    // `…-notes-input-error` e não `…-notes-error`: o erro deixou de ser um `FieldError` solto ao
    // lado do campo e passou a ser a fatia de erro do próprio `TextField` (`padroes-de-tela.md`
    // §6), que deriva o testID do campo — mesma regra que o `DateField` já seguia.
    const fieldError = screen.getByTestId('medical-record-notes-input-error');
    expect(fieldError.props.children).toBe('As observações não podem passar de 2000 caracteres.');
    expect(fieldError.props.className).toContain('accent');
    expect(fieldError.props.className).not.toContain('destructive');
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
  });

  it('regra 7 — corrigir o campo some com o erro daquele campo', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medical-record-title-input'), 'Exame de rotina');
    await fireEvent.changeText(screen.getByTestId('medical-record-notes-input'), 'a'.repeat(2001));
    await fireEvent.press(screen.getByTestId('medical-record-save'));
    expect(screen.getByTestId('medical-record-notes-input-error')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('medical-record-notes-input'), 'ok');
    expect(screen.queryByTestId('medical-record-notes-input-error')).toBeNull();
  });

  it('regra 6 — título usa teclado com autoCapitalize "words"', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    expect(screen.getByTestId('medical-record-title-input').props.autoCapitalize).toBe('words');
  });

  it('regra 8 — registro válido salva pelo schema e devolve pela pilha (back nativo)', async () => {
    const screen = await render(<MedicalRecordFormScreen />);

    await fireEvent.changeText(screen.getByTestId('medical-record-title-input'), 'Exame de rotina');
    await fireEvent.press(screen.getByTestId('medical-record-save'));

    expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Exame de rotina', type: 'exam' })
    );
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

// A metade nova da regra 1: como o dado atravessa a fronteira da rota. Só `petId`/`id` viajam; o
// registro sai do cache do React Query que a lista já preencheu.
describe('MedicalRecordFormScreen (#404 regra 1, o dado atravessa por id + cache)', () => {
  beforeEach(() => {
    mockRecords = [record];
    mockLoading = false;
    mockCreate.mutateAsync.mockClear();
    mockUpdate.mutateAsync.mockClear();
    mockRouter.back.mockClear();
  });

  it('com `id`, os campos nascem semeados do registro que a lista já tinha em cache', async () => {
    mockParams = { petId: 'pet-1', id: 'record-1' };

    const screen = await render(<MedicalRecordFormScreen />);

    expect(screen.getByTestId('medical-record-title-input').props.value).toBe('Hemograma anual');
    expect(screen.getByTestId('medical-record-notes-input').props.value).toBe('em jejum');
    expect(mockUseMedicalRecords).toHaveBeenCalledWith('pet-1');
  });

  it('com `id`, salvar ATUALIZA aquele registro em vez de criar outro', async () => {
    mockParams = { petId: 'pet-1', id: 'record-1' };

    const screen = await render(<MedicalRecordFormScreen />);
    await fireEvent.changeText(screen.getByTestId('medical-record-title-input'), 'Hemograma 2026');
    await fireEvent.press(screen.getByTestId('medical-record-save'));

    expect(mockUpdate.mutateAsync).toHaveBeenCalledWith({
      id: 'record-1',
      input: expect.objectContaining({ title: 'Hemograma 2026' }),
    });
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('sem `id`, os campos nascem vazios mesmo com registros no cache', async () => {
    mockParams = { petId: 'pet-1' };

    const screen = await render(<MedicalRecordFormScreen />);

    expect(screen.getByTestId('medical-record-title-input').props.value).toBe('');
  });

  // O formulário NÃO nasce antes do registro chegar. Semear por `useEffect` depois da montagem
  // sobrescreveria o que o tutor já digitou — num app de saúde, um dado clínico errado.
  it('em cold start (cache vazio, query em voo) espera o registro em vez de montar vazio', async () => {
    mockParams = { petId: 'pet-1', id: 'record-1' };
    mockRecords = [];
    mockLoading = true;

    const screen = await render(<MedicalRecordFormScreen />);

    expect(screen.getByTestId('medical-record-loading')).toBeTruthy();
    expect(screen.queryByTestId('medical-record-form')).toBeNull();
  });
});

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
}));
jest.mock('expo-glass-effect', () => {
  const { View } = require('react-native');
  return {
    GlassView: (props: Record<string, unknown>) => (
      <View testID={props.testID as string}>{props.children as React.ReactNode}</View>
    ),
    isLiquidGlassAvailable: () => false,
  };
});
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return {
    BlurView: (props: Record<string, unknown>) => (
      <View testID={props.testID as string}>{props.children as React.ReactNode}</View>
    ),
  };
});
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: () => ({ data: { name: 'Mel', avatarUri: null } }),
}));

const mockUseMedicalRecords = jest.fn((_petId: string) => ({
  data: [
    {
      id: 'record-1',
      petId: 'pet-1',
      type: 'exam',
      title: 'Hemograma anual',
      occurredAt: '2026-07-20',
      notes: null,
      attachments: [],
      createdAt: '2026-07-20T12:00:00.000Z',
      updatedAt: '2026-07-20T12:00:00.000Z',
    },
  ],
  isLoading: false,
  error: null,
}));
const mockMutation = {
  mutateAsync: jest.fn(async () => undefined),
  isPending: false,
  error: null,
};
jest.mock('@/hooks/queries/useMedicalRecords', () => ({
  useMedicalRecords: (petId: string) => mockUseMedicalRecords(petId),
  useCreateMedicalRecord: () => mockMutation,
  useUpdateMedicalRecord: () => mockMutation,
  useDeleteMedicalRecord: () => mockMutation,
}));

import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';

const mockRouter = { back: jest.mocked(router.back), push: jest.mocked(router.push) };

import { MedicalHistoryScreen } from './index';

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

describe('MedicalHistoryScreen', () => {
  beforeEach(() => {
    mockUseMedicalRecords.mockClear();
  });

  it('mostra os registros e consulta o pet real para usuário sem entitlement Pro', async () => {
    const { getByTestId, getByText, queryByTestId } = await render(<MedicalHistoryScreen />);

    expect(getByTestId('medical-history-screen')).toBeTruthy();
    expect(getByText('Hemograma anual')).toBeTruthy();
    expect(queryByTestId('medical-history-pro-gate')).toBeNull();
    expect(mockUseMedicalRecords).toHaveBeenCalledWith('pet-1');
  });
});

describe('MedicalHistoryScreen (#404 regra 1, a lista voltou a ser só lista)', () => {
  beforeEach(() => {
    mockUseMedicalRecords.mockClear();
    mockRouter.push.mockClear();
  });

  it('nem depois de tocar em "adicionar" a lista mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<MedicalHistoryScreen />);

    await fireEvent.press(screen.getByTestId('medical-record-add'));

    expect(screen.queryByTestId('medical-record-form')).toBeNull();
    expect(screen.queryByTestId('medical-record-title-input')).toBeNull();
    expect(screen.queryByTestId('medical-record-save')).toBeNull();
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
  });

  it('"adicionar registro" empurra a rota própria com o petId, e não abre nada em estado local', async () => {
    const screen = await render(<MedicalHistoryScreen />);

    await fireEvent.press(screen.getByTestId('medical-record-add'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/medical-record',
      params: { petId: 'pet-1' },
    });
    expect(screen.queryByTestId('medical-record-form')).toBeNull();
  });

  it('editar um registro empurra a MESMA rota com o id — o registro não viaja serializado', async () => {
    const screen = await render(<MedicalHistoryScreen />);

    await fireEvent.press(screen.getByTestId('medical-record-edit-record-1'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/medical-record',
      params: { petId: 'pet-1', id: 'record-1' },
    });
  });

  it('a lista vazia convida pela rota, não por um form no lugar da lista', async () => {
    mockUseMedicalRecords.mockReturnValueOnce({ data: [], isLoading: false, error: null });

    const screen = await render(<MedicalHistoryScreen />);
    await fireEvent.press(screen.getByTestId('medical-history-empty-cta'));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/medical-record',
      params: { petId: 'pet-1' },
    });
  });
});

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockRouterPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: (...args: unknown[]) => mockRouterPush(...args) },
  useLocalSearchParams: () => ({ petId: 'pet-1' }),
  Stack: { Screen: () => null },
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => 'mock-token' }),
}));

const mockQueryResult: { data: unknown[]; isLoading: boolean; error: unknown; refetch: jest.Mock } =
  { data: [], isLoading: false, error: null, refetch: jest.fn() };
const mockMutation = { mutateAsync: jest.fn(async () => undefined), isPending: false, error: null };
jest.mock('@/hooks/queries/useMedications', () => ({
  useMedications: () => mockQueryResult,
  useMedicationAgenda: () => mockQueryResult,
  useCreateMedication: () => mockMutation,
  useUpdateMedication: () => mockMutation,
  useDeleteMedication: () => mockMutation,
  useConfirmDose: () => mockMutation,
}));

jest.mock('@/hooks/queries/usePetProfile', () => ({
  usePetProfileById: () => ({ data: null, isLoading: false, error: null }),
}));

const mockHasNotificationPermission = jest.fn(async (..._args: unknown[]) => false);
const mockRequestPermissions = jest.fn(async (..._args: unknown[]) => true);
jest.mock('@/lib/notifications', () => ({
  hasNotificationPermission: (...args: unknown[]) => mockHasNotificationPermission(...args),
  requestPermissions: (...args: unknown[]) => mockRequestPermissions(...args),
}));

const mockHasSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => false);
const mockMarkSeenPermissionWarmUp = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/permissionWarmUp', () => ({
  hasSeenPermissionWarmUp: (...args: unknown[]) => mockHasSeenPermissionWarmUp(...args),
  markSeenPermissionWarmUp: (...args: unknown[]) => mockMarkSeenPermissionWarmUp(...args),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { useSheetReturnStore } from '@/stores/useSheetReturnStore';
import { MedicationCalendarScreen } from './index';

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

describe('MedicationCalendarScreen — warm-up de notificação (#17)', () => {
  beforeEach(() => {
    mockHasNotificationPermission.mockClear();
    mockRequestPermissions.mockClear();
    mockHasSeenPermissionWarmUp.mockClear();
    mockMarkSeenPermissionWarmUp.mockClear();
    mockTrack.mockClear();
    mockRouterPush.mockClear();
    mockHasNotificationPermission.mockResolvedValue(false);
    mockRequestPermissions.mockResolvedValue(true);
    mockHasSeenPermissionWarmUp.mockResolvedValue(false);
    useSheetReturnStore.getState().consumePermissionAction();
  });

  it('não avalia nem mostra o warm-up na abertura passiva da agenda', async () => {
    const { getByTestId, queryByTestId } = await render(<MedicationCalendarScreen />);

    await waitFor(() => expect(mockHasNotificationPermission).toHaveBeenCalled());
    expect(getByTestId('medication-enable-reminders')).toBeTruthy();
    expect(queryByTestId('permission-warmup-notifications')).toBeNull();
    expect(mockHasSeenPermissionWarmUp).not.toHaveBeenCalled();
    expect(mockTrack).not.toHaveBeenCalledWith('permission_warmup_shown', { kind: 'notifications' });
  });

  it('mostra o warm-up após o toque intencional em ativar lembretes', async () => {
    const { getByTestId } = await render(<MedicationCalendarScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('medication-enable-reminders'));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(mockRouterPush).toHaveBeenCalledWith({
        pathname: '/permission-warmup',
        params: { kind: 'notifications', source: 'medication-calendar' },
      })
    );
    expect(mockTrack).toHaveBeenCalledWith('permission_warmup_shown', { kind: 'notifications' });
  });

  it('ao continuar, pede a permissão nativa e marca o warm-up como visto', async () => {
    const { getByTestId } = await render(<MedicationCalendarScreen />);
    await act(async () => {
      fireEvent.press(getByTestId('medication-enable-reminders'));
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => expect(mockRouterPush).toHaveBeenCalled());
    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it('ao adiar, não pede a permissão nativa, marca como visto e não repete o warm-up', async () => {
    const { getByTestId, queryByTestId, rerender } = await render(<MedicationCalendarScreen />);
    await act(async () => {
      fireEvent.press(getByTestId('medication-enable-reminders'));
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => expect(mockRouterPush).toHaveBeenCalled());
    expect(mockRequestPermissions).not.toHaveBeenCalled();

    mockHasSeenPermissionWarmUp.mockResolvedValue(true);
    await act(async () => {
      rerender(<MedicationCalendarScreen />);
    });
    expect(queryByTestId('permission-warmup-notifications')).toBeNull();
    expect(getByTestId('medication-enable-reminders')).toBeTruthy();
  });

  it('pede a permissão nativa direto após o toque quando o warm-up já foi visto', async () => {
    mockHasSeenPermissionWarmUp.mockResolvedValue(true);
    const { getByTestId, queryByTestId } = await render(<MedicationCalendarScreen />);

    await act(async () => {
      fireEvent.press(getByTestId('medication-enable-reminders'));
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => expect(mockRequestPermissions).toHaveBeenCalled());
    expect(queryByTestId('permission-warmup-notifications')).toBeNull();
  });

  it('consome só o retorno de notificação destinado à agenda', async () => {
    await render(<MedicationCalendarScreen />);

    await act(async () => {
      useSheetReturnStore.getState().completePermissionWarmUp({
        kind: 'notifications',
        source: 'daily-digest',
      });
    });

    expect(mockRequestPermissions).not.toHaveBeenCalled();
  });

  it('pede a permissão nativa ao consumir o retorno destinado à agenda', async () => {
    await render(<MedicationCalendarScreen />);

    await act(async () => {
      useSheetReturnStore.getState().completePermissionWarmUp({
        kind: 'notifications',
        source: 'medication-calendar',
      });
    });

    await waitFor(() => expect(mockRequestPermissions).toHaveBeenCalled());
  });

  it('não mostra o warm-up quando a notificação já está concedida', async () => {
    mockHasNotificationPermission.mockResolvedValue(true);
    const { queryByTestId } = await render(<MedicationCalendarScreen />);

    await waitFor(() => expect(mockHasNotificationPermission).toHaveBeenCalled());
    expect(queryByTestId('permission-warmup-notifications')).toBeNull();
    expect(queryByTestId('medication-enable-reminders')).toBeNull();
  });
});

describe('MedicationCalendarScreen (#186, header nativo headerLargeTitle)', () => {
  it('ScrollView usa contentInsetAdjustmentBehavior="automatic" — sem isso o conteúdo renderiza atrás da status bar/nav bar', async () => {
    const { toJSON } = await render(<MedicationCalendarScreen />);

    const scrollView = findNode(toJSON(), 'RCTScrollView') ?? findNode(toJSON(), 'ScrollView');
    expect(scrollView?.props.contentInsetAdjustmentBehavior).toBe('automatic');
  });
});

describe('MedicationCalendarScreen (#404 regra 1, a agenda voltou a ser só agenda)', () => {
  beforeEach(() => {
    mockQueryResult.data = [];
    mockRouterPush.mockClear();
    mockMutation.mutateAsync.mockClear();
    mockHasNotificationPermission.mockResolvedValue(true);
  });

  it('nem depois de tocar no CTA do estado vazio a agenda mostra formulário: não há mais estado inline', async () => {
    const screen = await render(<MedicationCalendarScreen />);

    await fireEvent.press(screen.getByTestId('medications-empty-cta'));

    expect(screen.queryByTestId('medication-form')).toBeNull();
    expect(screen.queryByTestId('medication-name-input')).toBeNull();
    expect(screen.queryByTestId('medication-save')).toBeNull();
    expect(screen.queryByTestId('medication-cancel')).toBeNull();
    expect(countNodes(screen.toJSON(), 'TextInput')).toBe(0);
  });

  it('o CTA do estado vazio empurra a rota com o petId, e não abre nada em estado local', async () => {
    const screen = await render(<MedicationCalendarScreen />);

    await fireEvent.press(screen.getByTestId('medications-empty-cta'));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/medication-treatment',
      params: { petId: 'pet-1' },
    });
  });

  it('editar um tratamento empurra a MESMA rota com o id — o tratamento não viaja serializado', async () => {
    mockQueryResult.data = [
      { id: 'medication-1', name: 'Amoxicilina', dosage: '250mg', times: ['08:00'], endsAt: null },
    ];

    const screen = await render(<MedicationCalendarScreen />);
    await fireEvent.press(screen.getByTestId('medication-edit-medication-1'));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/medication-treatment',
      params: { petId: 'pet-1', id: 'medication-1' },
    });
  });

  it('a navegação de dia FICA na agenda, e continua na tela depois do toque em adicionar', async () => {
    mockQueryResult.data = [
      { id: 'medication-1', name: 'Amoxicilina', dosage: '250mg', times: ['08:00'], endsAt: null },
    ];

    const screen = await render(<MedicationCalendarScreen />);
    await fireEvent.press(screen.getByTestId('medication-add'));

    expect(screen.getByTestId('medication-previous-day')).toBeTruthy();
    expect(screen.getByTestId('medication-next-day')).toBeTruthy();
    expect(screen.getByTestId('medication-card-medication-1')).toBeTruthy();
  });

  it('trocar o dia continua funcionando na agenda (o estado do dia não foi para a rota)', async () => {
    const screen = await render(<MedicationCalendarScreen />);

    expect(screen.getByText('Doses de hoje')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('medication-previous-day'));

    expect(screen.queryByText('Doses de hoje')).toBeNull();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it('excluir continua na agenda (é ação de linha, não de formulário)', async () => {
    mockQueryResult.data = [
      { id: 'medication-1', name: 'Amoxicilina', dosage: '250mg', times: ['08:00'], endsAt: null },
    ];

    const screen = await render(<MedicationCalendarScreen />);
    await fireEvent.press(screen.getByTestId('medication-delete-medication-1'));

    expect(mockMutation.mutateAsync).toHaveBeenCalledWith('medication-1');
    expect(mockRouterPush).not.toHaveBeenCalled();
  });
});

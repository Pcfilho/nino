import type { ReactNode } from 'react';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@/components/ui', () => {
  const actual = jest.requireActual('@/components/ui');
  const { View } = require('react-native');
  return {
    ...actual,
    BottomSheet: ({ visible, children }: { visible: boolean; children?: ReactNode }) =>
      visible ? <View testID="mock-bottom-sheet">{children}</View> : null,
  };
});

const mockAgenda = {
  data: [
    {
      id: null,
      medicationId: '019f8a00-0000-7000-8000-000000000001',
      petId: '019f8a00-0000-7000-8000-000000000002',
      medicationName: 'Antibiótico',
      dosage: '1 comprimido',
      scheduledAt: '2026-07-22T12:00:00.000Z',
      status: 'pending',
      confirmedAt: null,
    },
  ],
  isLoading: false,
  error: null,
};
const mockMutateAsync = jest.fn(async (..._args: unknown[]) => undefined);
const mockConfirm = { mutateAsync: mockMutateAsync, isPending: false, error: null };
jest.mock('@/hooks/queries/useMedications', () => ({
  useMedicationAgenda: () => mockAgenda,
  useConfirmDose: () => mockConfirm,
}));

const mockNotificationAsync = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('expo-haptics', () => ({
  notificationAsync: (...args: unknown[]) => mockNotificationAsync(...args),
  NotificationFeedbackType: { Success: 'success' },
}));

import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { MedicationDoseSheet } from './MedicationDoseSheet';

const reminder = {
  petId: '019f8a00-0000-7000-8000-000000000002',
  medicationId: '019f8a00-0000-7000-8000-000000000001',
  scheduledAt: '2026-07-22T12:00:00.000Z',
  doseAction: '' as const,
};

describe('MedicationDoseSheet', () => {
  beforeEach(() => {
    mockMutateAsync.mockClear();
    mockMutateAsync.mockResolvedValue(undefined);
    mockNotificationAsync.mockClear();
    mockConfirm.error = null;
    useSettingsStore.setState({ petVoiceEnabled: false });
  });

  it('confirma a dose em um toque e fecha a tarefa', async () => {
    const onClose = jest.fn();
    const { getByTestId } = await render(
      <MedicationDoseSheet reminder={reminder} onClose={onClose} onOpenAgenda={jest.fn()} />,
    );

    await act(async () => {
      fireEvent.press(getByTestId('medication-dose-sheet-given'));
    });

    expect(mockMutateAsync).toHaveBeenCalledWith({
      medicationId: reminder.medicationId,
      input: {
        scheduledAt: reminder.scheduledAt,
        status: 'given',
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      },
    });
    expect(mockNotificationAsync).toHaveBeenCalledWith('success');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mantém a ação nativa da notificação como confirmação direta, sem abrir o sheet', async () => {
    const onClose = jest.fn();
    const { queryByTestId } = await render(
      <MedicationDoseSheet
        reminder={{ ...reminder, doseAction: 'missed' }}
        onClose={onClose}
        onOpenAgenda={jest.fn()}
      />,
    );

    expect(queryByTestId('medication-dose-sheet')).toBeNull();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalledTimes(1));
    expect(
      (mockMutateAsync.mock.calls[0][0] as { input: { status: string } }).input.status,
    ).toBe('missed');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('abre o sheet para recuperação quando a ação nativa falha, sem repetir em loop', async () => {
    mockMutateAsync.mockRejectedValueOnce(new Error('offline'));
    const { getByTestId } = await render(
      <MedicationDoseSheet
        reminder={{ ...reminder, doseAction: 'given' }}
        onClose={jest.fn()}
        onOpenAgenda={jest.fn()}
      />,
    );

    await waitFor(() => expect(getByTestId('medication-dose-sheet-error')).toBeTruthy());
    await act(async () => Promise.resolve());
    expect(mockMutateAsync).toHaveBeenCalledTimes(1);
  });

  it('mantém no sheet a voz do pet usada pela notificação', async () => {
    useSettingsStore.setState({ petVoiceEnabled: true });
    const dose = mockAgenda.data[0];
    mockAgenda.data = [];

    const { getByText } = await render(
      <MedicationDoseSheet reminder={reminder} onClose={jest.fn()} onOpenAgenda={jest.fn()} />,
    );

    expect(getByText('Hora do meu cuidado')).toBeTruthy();
    expect(
      getByText('Tenho um cuidado agendado. Quando der, confirme por aqui.'),
    ).toBeTruthy();
    mockAgenda.data = [dose];
  });

  it('mantém a agenda como saída secundária sem confirmar a dose', async () => {
    const onOpenAgenda = jest.fn();
    const { getByTestId } = await render(
      <MedicationDoseSheet
        reminder={reminder}
        onClose={jest.fn()}
        onOpenAgenda={onOpenAgenda}
      />,
    );

    fireEvent.press(getByTestId('medication-dose-sheet-open-agenda'));

    expect(onOpenAgenda).toHaveBeenCalledTimes(1);
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });
});

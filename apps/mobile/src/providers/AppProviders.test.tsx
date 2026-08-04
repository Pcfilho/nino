jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockRouterPush = jest.fn();
const mockRouterReplace = jest.fn();
jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockRouterPush(...args),
    replace: (...args: unknown[]) => mockRouterReplace(...args),
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  initAnalytics: jest.fn(),
  track: (...args: unknown[]) => mockTrack(...args),
}));

// @sentry/react-native publica ESM puro — o transform padrão do Jest não parseia (mesmo padrão
// de mock de error-boundary.test.tsx/capture.test.tsx, #277).
const mockSetTag = jest.fn();
jest.mock('@sentry/react-native', () => ({
  setTag: (...args: unknown[]) => mockSetTag(...args),
}));

const mockGetAnonSessionId = jest.fn(async () => 'anon-session-test');
jest.mock('@/lib/anonSession', () => ({
  getAnonSessionId: () => mockGetAnonSessionId(),
}));

const mockGetInitialReminderResponse = jest.fn();
const mockRegisterCategory = jest.fn(async (..._args: unknown[]) => undefined);
const mockUnsubscribe = jest.fn();
let reminderListener: ((data: Record<string, unknown>) => void) | null = null;
jest.mock('@/lib/notifications', () => ({
  getInitialReminderResponse: (...args: unknown[]) => mockGetInitialReminderResponse(...args),
  registerMedicationNotificationCategory: (...args: unknown[]) => mockRegisterCategory(...args),
  subscribeToReminderResponses: (listener: (data: Record<string, unknown>) => void) => {
    reminderListener = listener;
    return mockUnsubscribe;
  },
}));

jest.mock('./module-providers', () => ({
  ModuleProviders: ({ children }: { children: React.ReactNode }) => children,
}));

const mockMedicationDoseSheet = jest.fn((_props: unknown) => null);
jest.mock('@/screens/MedicationCalendar/components/MedicationDoseSheet', () => ({
  MedicationDoseSheet: (props: unknown) => mockMedicationDoseSheet(props),
}));

import { act, render, waitFor } from '@testing-library/react-native';
import { View } from 'react-native';

import { AppProviders } from './AppProviders';

const medicationData = {
  type: 'medication_reminder',
  petId: 'pet-1',
  medicationId: 'medication-1',
  scheduledAt: '2026-07-22T12:00:00.000Z',
};

describe('AppProviders — respostas de notificação', () => {
  beforeEach(() => {
    mockRouterPush.mockClear();
    mockRouterReplace.mockClear();
    mockTrack.mockClear();
    mockRegisterCategory.mockClear();
    mockUnsubscribe.mockClear();
    mockMedicationDoseSheet.mockClear();
    mockGetInitialReminderResponse.mockReset();
    mockGetInitialReminderResponse.mockResolvedValue(null);
    mockSetTag.mockClear();
    mockGetAnonSessionId.mockClear();
    reminderListener = null;
  });

  it('marca a anon_session_id como tag do Sentry ao montar (#403)', async () => {
    await render(
      <AppProviders>
        <View />
      </AppProviders>,
    );

    await waitFor(() => expect(mockSetTag).toHaveBeenCalledWith('anon_session_id', 'anon-session-test'));
    // Exatamente essa chamada — nunca o objeto de identidade inteiro nem qualquer outro campo
    // (trava de privacidade #403: tag carrega SÓ a id de sessão, nunca payload extra).
    expect(mockSetTag).toHaveBeenCalledTimes(1);
  });

  it('abre a confirmação de dose em sheet sem navegar para a agenda', async () => {
    await render(
      <AppProviders>
        <View />
      </AppProviders>,
    );
    await waitFor(() => expect(reminderListener).not.toBeNull());

    await act(async () => reminderListener?.(medicationData));

    await waitFor(() => expect(mockMedicationDoseSheet).toHaveBeenCalled());
    expect(mockMedicationDoseSheet.mock.calls.at(-1)?.[0]).toMatchObject({
      reminder: {
        petId: medicationData.petId,
        medicationId: medicationData.medicationId,
        scheduledAt: medicationData.scheduledAt,
        doseAction: '',
      },
    });
    expect(mockRouterPush).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/medications' }),
    );
    expect(mockRouterReplace).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('medication_reminder_acted', {
      pet_id: medicationData.petId,
      medication_id: medicationData.medicationId,
      action: 'open_sheet',
      source: 'response',
    });
  });

  it('preserva a agenda como saída secundária do sheet', async () => {
    await render(
      <AppProviders>
        <View />
      </AppProviders>,
    );
    await waitFor(() => expect(reminderListener).not.toBeNull());
    await act(async () => reminderListener?.(medicationData));
    await waitFor(() => expect(mockMedicationDoseSheet).toHaveBeenCalled());
    const sheetProps = mockMedicationDoseSheet.mock.calls.at(-1)?.[0] as {
      onOpenAgenda: () => void;
    };

    await act(async () => sheetProps.onOpenAgenda());

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/medications',
      params: {
        petId: medicationData.petId,
        medicationId: medicationData.medicationId,
        scheduledAt: medicationData.scheduledAt,
      },
    });
  });

  it('no cold start deixa Hoje sob o sheet, conforme a gramática de navegação', async () => {
    mockGetInitialReminderResponse.mockResolvedValue(medicationData);
    await render(
      <AppProviders>
        <View />
      </AppProviders>,
    );

    await waitFor(() => expect(mockMedicationDoseSheet).toHaveBeenCalled());
    expect(mockRouterReplace).toHaveBeenCalledWith({
      pathname: '/daily-digest',
      params: { petId: medicationData.petId },
    });
  });

  it('preserva a navegação existente da notificação do resumo diário', async () => {
    await render(
      <AppProviders>
        <View />
      </AppProviders>,
    );
    await waitFor(() => expect(reminderListener).not.toBeNull());

    await act(async () => reminderListener?.({ type: 'daily_digest', petId: 'pet-1' }));

    expect(mockRouterPush).toHaveBeenCalledWith({
      pathname: '/daily-digest',
      params: { petId: 'pet-1' },
    });
    expect(mockTrack).toHaveBeenCalledWith('digest_notification_acted', { petId: 'pet-1' });
    expect(mockMedicationDoseSheet).not.toHaveBeenCalled();
  });
});

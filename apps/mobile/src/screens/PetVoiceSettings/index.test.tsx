import { fireEvent, render } from '@testing-library/react-native';
import { Alert } from 'react-native';

import i18n from '@/i18n';
import { useSettingsStore } from '@/stores/useSettingsStore';

import { PetVoiceSettingsScreen } from '.';

const mockTrack = jest.fn();
const mockTrackWithSession = jest.fn();
const mockSignOut = jest.fn(async () => undefined);
const mockRouterReplace = jest.fn();
const mockRouterPush = jest.fn();
const mockDeleteCartoon = jest.fn();
const mockDeleteAllCartoons = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
  trackWithSession: (...args: unknown[]) => mockTrackWithSession(...args),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, loading: false, getToken: async () => null, signOut: mockSignOut }),
}));

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: {
    replace: (...args: unknown[]) => mockRouterReplace(...args),
    push: (...args: unknown[]) => mockRouterPush(...args),
  },
}));

jest.mock('@/lib/localCartoon', () => ({
  deleteCartoon: (...args: unknown[]) => mockDeleteCartoon(...args),
  deleteAllCartoons: (...args: unknown[]) => mockDeleteAllCartoons(...args),
}));

describe('PetVoiceSettingsScreen', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mockTrackWithSession.mockClear();
    mockSignOut.mockClear();
    mockRouterReplace.mockClear();
    mockRouterPush.mockClear();
    mockDeleteCartoon.mockClear();
    mockDeleteAllCartoons.mockClear();
    useSettingsStore.setState({ petVoiceEnabled: false });
  });

  it('persiste e instrumenta o toggle de primeira pessoa', async () => {
    const { getByTestId } = await render(<PetVoiceSettingsScreen />);

    fireEvent(getByTestId('settings-pet-voice-toggle'), 'valueChange', true);

    expect(useSettingsStore.getState().petVoiceEnabled).toBe(true);
    expect(mockTrack).toHaveBeenCalledWith('pet_voice_setting_changed', { enabled: true });
  });

  it('pede confirmação antes de sair, e o botão de cancelar não desconecta ninguém', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    const { getByTestId } = await render(<PetVoiceSettingsScreen />);

    fireEvent.press(getByTestId('settings-sign-out'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alertSpy.mock.calls[0]!;
    expect(title).toBe(i18n.t('settings.account.signOut.confirmTitle'));
    expect(message).toBe(i18n.t('settings.account.signOut.confirmMessage'));
    expect(buttons).toHaveLength(2);
    const cancelButton = buttons!.find((button) => button.style === 'cancel');
    expect(cancelButton?.onPress).toBeUndefined();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('sair de fato encerra a sessão e NÃO navega nem apaga o cartoon do device', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert');
    const { getByTestId } = await render(<PetVoiceSettingsScreen />);

    fireEvent.press(getByTestId('settings-sign-out'));
    const buttons = alertSpy.mock.calls[0]![2]!;
    const confirmButton = buttons.find((button) => button.style === 'destructive');

    await confirmButton!.onPress!();

    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockTrackWithSession).toHaveBeenCalledWith('sign_out_confirmed', { source: 'settings' });
    expect(mockRouterReplace).not.toHaveBeenCalled();
    expect(mockRouterPush).not.toHaveBeenCalled();
    expect(mockDeleteCartoon).not.toHaveBeenCalled();
    expect(mockDeleteAllCartoons).not.toHaveBeenCalled();
  });
});

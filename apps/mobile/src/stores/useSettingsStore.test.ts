jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

import { useSettingsStore } from './useSettingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.setState({ theme: 'dark', petVoiceEnabled: false });
  });

  it('alterna o tema', () => {
    expect(useSettingsStore.getState().theme).toBe('dark');
    useSettingsStore.getState().setTheme('light');
    expect(useSettingsStore.getState().theme).toBe('light');
  });

  it('alterna a voz em primeira pessoa do pet', () => {
    expect(useSettingsStore.getState().petVoiceEnabled).toBe(false);
    useSettingsStore.getState().setPetVoiceEnabled(true);
    expect(useSettingsStore.getState().petVoiceEnabled).toBe(true);
  });
});

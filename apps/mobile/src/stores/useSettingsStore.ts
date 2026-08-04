import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type Theme = 'dark' | 'light';

interface SettingsState {
  theme: Theme;
  petVoiceEnabled: boolean;
  setTheme: (theme: Theme) => void;
  setPetVoiceEnabled: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      petVoiceEnabled: false,
      setTheme: (theme) => set({ theme }),
      setPetVoiceEnabled: (petVoiceEnabled) => set({ petVoiceEnabled }),
    }),
    {
      name: 'nino-settings-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ theme, petVoiceEnabled }) => ({ theme, petVoiceEnabled }),
    }
  )
);

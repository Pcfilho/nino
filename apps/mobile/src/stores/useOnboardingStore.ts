import type { GenerationPetIdentity } from '@nino/shared';
import { create } from 'zustand';

type Species = 'dog' | 'cat';

interface OnboardingState {
  species: Species | null;
  petName: string;
  visionIdentity: GenerationPetIdentity | null;
  setPetName: (petName: string) => void;
  setVisionIdentity: (identity: GenerationPetIdentity | null) => void;
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  species: null,
  petName: '',
  visionIdentity: null,
  setPetName: (petName) => set({ petName }),
  setVisionIdentity: (visionIdentity) =>
    set({ visionIdentity, species: visionIdentity?.species ?? null }),
  reset: () => set({ species: null, petName: '', visionIdentity: null }),
}));

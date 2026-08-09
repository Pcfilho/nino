import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import { useCreatePetProfile, usePetProfile } from './usePetProfile';

export type SeedPetErrorCode = 'unauthenticated' | 'missing_species';

export class SeedPetError extends Error {
  constructor(readonly code: SeedPetErrorCode) {
    super(`pet seed failed: ${code}`);
    this.name = 'SeedPetError';
  }
}

export function useSeedPetFromOnboarding() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const species = useOnboardingStore((state) => state.species);
  const name = useOnboardingStore((state) => state.petName);
  const profile = usePetProfile();
  const create = useCreatePetProfile();

  return {
    isPending: create.isPending,
    async seed(override?: { species: Species; name?: string }): Promise<void> {
      if (!user) throw new SeedPetError('unauthenticated');
      const seedSpecies = override?.species ?? species;
      const seedName = override ? (override.name ?? '') : name;
      if (!seedSpecies) throw new SeedPetError('missing_species');
      const existing = profile.data ?? (await profile.refetch()).data;
      if (existing) return;
      await create.mutateAsync({
        name: seedName.trim() || t('common.petFallbackName'),
        species: seedSpecies,
        sizeCategory: null,
        breed: null,
        baseColor: null,
        birthdate: null,
        birthdateIsEstimated: false,
        sex: null,
        neutered: null,
        photoUri: null,
        avatarUri: null,
      });
    },
  };
}

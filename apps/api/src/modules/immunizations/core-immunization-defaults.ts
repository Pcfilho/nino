import type { CoreVaccineAntigen, CoreVaccineKey, Species } from '@nino/shared';

interface CoreVaccineDefault {
  key: CoreVaccineKey;
  antigens: CoreVaccineAntigen[];
}

const RABIES: CoreVaccineDefault = {
  key: 'rabies',
  antigens: ['rabies'],
};

/**
 * Checklist inicial aprovado no #301, extraido de care-defaults-especie-fase.md.
 * E orientacao geral, sem produto, dose ou calendario sugeridos.
 */
const CORE_VACCINES_BY_SPECIES: Record<Species, CoreVaccineDefault[]> = {
  dog: [
    { key: 'dog_polyvalent', antigens: ['cdv', 'cav', 'cpv_2'] },
    RABIES,
  ],
  cat: [
    { key: 'cat_trivalent', antigens: ['fpv', 'fhv_1', 'fcv'] },
    RABIES,
  ],
};

export function coreVaccinesForSpecies(species: Species): CoreVaccineDefault[] {
  return CORE_VACCINES_BY_SPECIES[species];
}

export function isCoreVaccineForSpecies(species: Species, key: CoreVaccineKey): boolean {
  return CORE_VACCINES_BY_SPECIES[species].some((item) => item.key === key);
}

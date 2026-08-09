import type { CoreVaccineKey } from '@nino/shared';

export const coreVaccineNameKeys: Record<
  CoreVaccineKey,
  | 'vaccinations.defaults.dogPolyvalent'
  | 'vaccinations.defaults.catTrivalent'
  | 'vaccinations.defaults.rabies'
> = {
  dog_polyvalent: 'vaccinations.defaults.dogPolyvalent',
  cat_trivalent: 'vaccinations.defaults.catTrivalent',
  rabies: 'vaccinations.defaults.rabies',
};

import {
  updateImmunizationSchema,
  updateDietPlanSchema,
  updateMedicationSchema,
  updatePetProfileSchema,
  updateWeightEntrySchema,
} from '@nino/shared';

describe('partial update contracts', () => {
  it('does not inject create defaults into omitted fields', () => {
    expect(updatePetProfileSchema.parse({ name: 'Rex' })).toEqual({ name: 'Rex' });
    expect(updateImmunizationSchema.parse({ name: 'V4' })).toEqual({ name: 'V4' });
    expect(updateMedicationSchema.parse({ dosage: '2 ml' })).toEqual({ dosage: '2 ml' });
    expect(updateWeightEntrySchema.parse({ weightKg: 12 })).toEqual({ weightKg: 12 });
    expect(updateDietPlanSchema.parse({ portionAmount: 90 })).toEqual({ portionAmount: 90 });
  });

  it('still accepts explicit null and false values', () => {
    expect(updatePetProfileSchema.parse({ breed: null, neutered: false })).toEqual({
      breed: null,
      neutered: false,
    });
    expect(updateMedicationSchema.parse({ active: false })).toEqual({ active: false });
    expect(updateDietPlanSchema.parse({ notes: null, active: false })).toEqual({
      notes: null,
      active: false,
    });
  });
});

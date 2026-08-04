import { createDietPlanSchema, dailyPortion } from '@nino/shared';

describe('diet plan', () => {
  it('derives only the manual daily total', () => {
    expect(dailyPortion({ portionAmount: 80, mealsPerDay: 2 })).toBe(160);
  });
  it('requires one unique time per meal', () => {
    expect(createDietPlanSchema.safeParse({ foodName: 'Ração', portionAmount: 80, portionUnit: 'g', mealsPerDay: 2, times: ['08:00'] }).success).toBe(false);
    expect(createDietPlanSchema.safeParse({ foodName: 'Ração', portionAmount: 80, portionUnit: 'g', mealsPerDay: 2, times: ['08:00', '08:00'] }).success).toBe(false);
  });
});

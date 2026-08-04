import { z } from 'zod';

export const onboardingSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1, 'Nome obrigatório'),
});

export type Onboarding = z.infer<typeof onboardingSchema>;

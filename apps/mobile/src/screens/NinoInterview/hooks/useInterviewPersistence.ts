import type { CreateWeightEntryInput, UpdatePetProfile } from '@nino/shared';
import { useCallback } from 'react';

import { usePetProfile, useUpdatePetProfile } from '@/hooks/queries/usePetProfile';
import { useCreateWeight } from '@/hooks/queries/useWeights';
import { trackWithSession } from '@/lib/analytics';

import {
  estimatedBirthdate,
  type InterviewAnswers,
  sizeCategoryFor,
  sizeCategoryForWeightKg,
} from '../carePlan';

function todayIsoDate(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function useInterviewPersistence() {
  const profile = usePetProfile();
  const update = useUpdatePetProfile();
  const petId = profile.data?.id ?? null;
  const createWeight = useCreateWeight(petId ?? '');

  return useCallback(
    (answers: InterviewAnswers): boolean => {
      if (!petId) return false;
      const input: UpdatePetProfile = {};
      if (answers.name?.trim()) input.name = answers.name.trim();
      if (answers.species) input.species = answers.species;
      if (answers.traits.breed) input.breed = answers.traits.breed;
      if (answers.traits.color) input.baseColor = answers.traits.color;
      if (answers.ageBand) {
        input.birthdate = estimatedBirthdate(answers.ageBand);
        input.birthdateIsEstimated = true;
      }
      if (answers.weightKg !== null) {
        input.sizeCategory = sizeCategoryForWeightKg(answers.species, answers.weightKg);
      } else if (answers.weightBand) {
        input.sizeCategory = sizeCategoryFor(answers.species, answers.weightBand);
      }

      if (answers.weightKg !== null) {
        const weightInput: CreateWeightEntryInput = {
          weightKg: answers.weightKg,
          measuredAt: todayIsoDate(),
          notes: null,
        };
        createWeight.mutate(weightInput, {
          onError: (error) => {
            trackWithSession('nino_interview_persist_failed', {
              fields: 'weightKg',
              reason: error instanceof Error ? error.message : 'unknown',
            });
          },
        });
      }

      if (Object.keys(input).length === 0) return true;
      update.mutate(
        { id: petId, input },
        {
          onError: (error) => {
            trackWithSession('nino_interview_persist_failed', {
              fields: Object.keys(input).sort().join(','),
              reason: error instanceof Error ? error.message : 'unknown',
            });
          },
        }
      );
      return true;
    },
    [petId, update, createWeight]
  );
}

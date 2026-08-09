import type { Species } from '@nino/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { trackWithSession } from '@/lib/analytics';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

import {
  type ConfirmedTraits,
  EMPTY_ANSWERS,
  EMPTY_TRAITS,
  type InterviewAnswers,
} from '../carePlan';
import { type IdentityTrait, traitsFromIdentity } from '../identityTraits';

export type InterviewStep = 'name' | 'identity' | 'age' | 'weight' | 'vaccines' | 'plan';

export type IdentityMode = 'confirm' | 'ask' | 'none';

export interface InterviewFlow {
  step: InterviewStep;
  identityMode: IdentityMode;
  traits: readonly IdentityTrait[];
  answers: InterviewAnswers;
  displayName: string;
  questionCount: number;
  questionIndex: number;
  speciesAnswered: boolean;
  curiosityBreed: string | null;
  goBack: (() => void) | undefined;
  skip: (step: InterviewStep) => void;
  answer: (patch: Partial<InterviewAnswers>, event: { step: InterviewStep; value: string }) => void;
  submitName: (name: string) => void;
  selectSpecies: (species: Species) => void;
  confirmIdentity: (kept: ConfirmedTraits) => void;
}

export function useInterviewFlow(): InterviewFlow {
  const { t } = useTranslation();
  const petName = useOnboardingStore((state) => state.petName);
  const setPetName = useOnboardingStore((state) => state.setPetName);
  const storeIdentity = useOnboardingStore((state) => state.visionIdentity);

  const [visionIdentity] = useState(storeIdentity);
  const [needsName] = useState(() => !petName.trim());

  const traits = useMemo(() => traitsFromIdentity(visionIdentity), [visionIdentity]);
  const identityMode: IdentityMode =
    visionIdentity === null ? 'ask' : traits.length > 0 ? 'confirm' : 'none';

  const steps = useMemo<readonly InterviewStep[]>(
    () => [
      ...(needsName ? (['name'] as const) : []),
      ...(identityMode === 'none' ? [] : (['identity'] as const)),
      'age' as const,
      'weight' as const,
      'vaccines' as const,
      'plan' as const,
    ],
    [identityMode, needsName]
  );

  const [index, setIndex] = useState(0);
  const [speciesAnswered, setSpeciesAnswered] = useState(false);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [answers, setAnswers] = useState<InterviewAnswers>(() => ({
    ...EMPTY_ANSWERS,
    species: visionIdentity?.species ?? null,
  }));
  const step = steps[index] ?? 'plan';
  const displayName = answers.name?.trim() || petName.trim() || t('ninoInterview.fallbackName');

  const movingRef = useRef(false);

  useEffect(() => {
    movingRef.current = false;
    trackWithSession('nino_interview_step_viewed', { step });
  }, [step]);

  const advance = useCallback(() => {
    if (movingRef.current) return;
    movingRef.current = true;
    setIndex((current) => Math.min(current + 1, steps.length - 1));
  }, [steps.length]);

  const goBack = useCallback(() => {
    if (movingRef.current) return;
    movingRef.current = true;
    setIndex((current) => Math.max(0, current - 1));
  }, []);

  const answer = useCallback(
    (patch: Partial<InterviewAnswers>, event: { step: InterviewStep; value: string }) => {
      if (movingRef.current) return;
      setAnswers((current) => ({ ...current, ...patch }));
      trackWithSession('nino_interview_answered', { step: event.step, value: event.value });
      advance();
    },
    [advance]
  );

  const clearedBySkip = useCallback(
    (skipped: InterviewStep): Partial<InterviewAnswers> => {
      switch (skipped) {
        case 'name':
          return { name: null };
        case 'identity':
          return identityMode === 'ask'
            ? { species: null, traits: EMPTY_TRAITS }
            : { traits: EMPTY_TRAITS };
        case 'age':
          return { ageBand: null };
        case 'weight':
          return { weightBand: null, weightKg: null };
        case 'vaccines':
          return { vaccineStatus: null };
        default:
          return {};
      }
    },
    [identityMode]
  );

  const skip = useCallback(
    (skipped: InterviewStep) => {
      if (movingRef.current) return;
      setAnswers((current) => ({ ...current, ...clearedBySkip(skipped) }));
      if (skipped === 'identity' && identityMode === 'ask') setSpeciesAnswered(false);
      trackWithSession('nino_interview_step_skipped', { step: skipped });
      advance();
    },
    [advance, clearedBySkip, identityMode]
  );

  const submitName = useCallback(
    (name: string) => {
      setPetName(name);
      answer({ name }, { step: 'name', value: 'answered' });
    },
    [answer, setPetName]
  );

  const selectSpecies = useCallback(
    (species: Species) => {
      setSpeciesAnswered(true);
      answer({ species }, { step: 'identity', value: species });
    },
    [answer]
  );

  const confirmIdentity = useCallback(
    (kept: ConfirmedTraits) => {
      if (movingRef.current) return;
      setAnswers((current) => ({ ...current, traits: kept }));
      setIdentityConfirmed(true);
      trackWithSession('nino_interview_identity_confirmed', {
        kept: [kept.breed, kept.color, kept.coat].filter(Boolean).length,
        offered: traits.length,
      });
      advance();
    },
    [advance, traits.length]
  );

  const curiosityBreed = identityConfirmed
    ? answers.traits.breed
    : (visionIdentity?.breedGuess ?? null);

  return {
    step,
    identityMode,
    traits,
    answers,
    displayName,
    questionCount: steps.length - 1,
    questionIndex: index,
    speciesAnswered,
    curiosityBreed,
    goBack: index > 0 ? goBack : undefined,
    skip,
    answer,
    submitName,
    selectSpecies,
    confirmIdentity,
  };
}

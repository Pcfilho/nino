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

/** Como o passo de identidade se comporta nesta sessão — ver `identityMode`, abaixo. */
export type IdentityMode = 'confirm' | 'ask' | 'none';

export interface InterviewFlow {
  step: InterviewStep;
  identityMode: IdentityMode;
  /** As fichas que a vision mediu, prontas para confirmação por toque. */
  traits: readonly IdentityTrait[];
  answers: InterviewAnswers;
  /** O nome que TODA pergunta interpola. Nunca vazio: cai no genérico. */
  displayName: string;
  /** Quantas PERGUNTAS esta entrevista tem. O plano não conta: ele é o destino, não uma pergunta. */
  questionCount: number;
  /** Em qual pergunta o tutor está, base 0. No plano vale `questionCount`. */
  questionIndex: number;
  speciesAnswered: boolean;
  /** A raça que alimenta a curiosidade (#348) — a CONFIRMADA, ou o palpite se o passo foi pulado. */
  curiosityBreed: string | null;
  /** Ausente no primeiro passo: não há para onde voltar. */
  goBack: (() => void) | undefined;
  skip: (step: InterviewStep) => void;
  answer: (patch: Partial<InterviewAnswers>, event: { step: InterviewStep; value: string }) => void;
  submitName: (name: string) => void;
  selectSpecies: (species: Species) => void;
  confirmIdentity: (kept: ConfirmedTraits) => void;
}

/**
 * A máquina de passos da entrevista (#346) — tudo que decide QUAL pergunta aparece e o que
 * sobrevive a cada resposta. Fica fora da tela porque a tela não é o lugar de guardar regra:
 * o `index.tsx` monta o palco, este hook conduz a conversa.
 *
 * Três leis mandam aqui:
 * 1. **spec-06 §10.2** — toda pergunta se manifesta no plano. O mapa pergunta→linha está em
 *    `carePlan.ts`.
 * 2. **ADR 0007** — tudo pulável, nada bloqueia, e pular não gera pendência acusatória.
 * 3. **spec-06 §9.5** — "em nenhum momento a única porta é para a frente": dá para voltar e
 *    corrigir qualquer resposta já dada.
 */
export function useInterviewFlow(): InterviewFlow {
  const { t } = useTranslation();
  const petName = useOnboardingStore((state) => state.petName);
  const setPetName = useOnboardingStore((state) => state.setPetName);
  const storeIdentity = useOnboardingStore((state) => state.visionIdentity);

  // CONGELA a identidade na montagem. O wiring da #341 popula `visionIdentity` a partir do poll,
  // ou seja, de forma ASSÍNCRONA: se ela chegasse no meio da entrevista, o array de passos
  // cresceria de 4 pra 5 com o índice parado e o usuário seria jogado uma tela pra trás, além de
  // a espécie (lida no inicializador do state) ficar defasada e mostrar a escala de peso errada.
  // (state sem setter, não ref: ler `ref.current` durante o render é proibido pelo eslint do
  // React, e aqui o valor É de render.)
  const [visionIdentity] = useState(storeIdentity);
  // #341: quem PULOU o nome no reveal chega aqui com o pet já criado, mas chamado de "seu pet".
  // Esta é a única segunda chance dentro do funil, então a entrevista pergunta. Congelado na
  // montagem pelo mesmo motivo da identidade: o passo entra no array de passos, e um array que
  // encolhe no meio da entrevista (a resposta preenche `petName` no store) jogaria o usuário uma
  // tela pra trás com o índice parado.
  const [needsName] = useState(() => !petName.trim());

  const traits = useMemo(() => traitsFromIdentity(visionIdentity), [visionIdentity]);
  // Sem identidade, o Nino pergunta a espécie. Com identidade mas sem nenhuma ficha (a vision
  // pode devolver `breedGuess`/`baseColor`/`coatLength` nulos com identidade presente), não há
  // o que confirmar nem o que perguntar: a espécie já é garantida, então o passo some.
  const identityMode: IdentityMode =
    visionIdentity === null ? 'ask' : traits.length > 0 ? 'confirm' : 'none';

  // O nome vem PRIMEIRO: todo passo seguinte interpola `{{name}}`, e perguntar a idade "do seu
  // pet" pra só depois descobrir que ele se chama Bidu inverte a conversa.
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
  // A resposta do passo do nome manda: quem acabou de digitar "Bidu" vê "Bidu" na pergunta
  // seguinte, sem esperar o PATCH voltar. Só depois disso o store e, por último, o fallback.
  const displayName = answers.name?.trim() || petName.trim() || t('ninoInterview.fallbackName');

  // Trava de reentrância (mesmo padrão do confirmPhoto no #294): `setIndex` usa updater
  // funcional e o state só muda no próximo render, então dois toques antes do commit passariam
  // os dois pela guarda e o usuário pularia uma pergunta inteira sem perceber. Um ref muda de
  // valor na hora; ele reabre quando o passo efetivamente troca.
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

  // Pular DEPOIS de já ter respondido é uma RETRATAÇÃO, não um "deixa como estava": o tutor
  // voltou justamente pra tirar aquela resposta. Antes, `skip` só avançava — a resposta velha
  // sobrevivia, aparecia no plano e ainda ia pro PATCH (`birthdate` de 9 anos atrás por uma
  // idade que ele acabou de retirar). Agora o passo pulado zera o que ele alimentava.
  //
  // `identity` tem dois modos e só um deles é resposta do tutor: no modo `confirm` a espécie
  // veio da VISION e sobrevive ao skip (o tutor nunca a afirmou, logo não pode retratá-la);
  // no modo `ask` foi ele quem respondeu, então some junto.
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
      // O store também recebe: `petName` é o que o resto do app lê pra falar do pet, e o PATCH do
      // perfil só sai no fim da entrevista (`useInterviewPersistence`).
      setPetName(name);
      // `value: 'answered'`, NUNCA o nome. Todo outro passo manda a opção escolhida porque é enum
      // fechado; aqui o valor é texto livre que o tutor escreveu sobre o pet dele, e analytics não
      // é lugar de dado assim. O que a métrica precisa saber é se a segunda chance converteu, e
      // isso "answered" já diz.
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

  // #348: a raça que alimenta a curiosidade é a CONFIRMADA. Se o tutor derrubou a ficha da
  // raça, `traits.breed` é null e nada aparece — contar curiosidade de uma raça que ele acabou
  // de negar seria pior que não contar nenhuma. Se o passo foi pulado (ou nem existiu), o
  // palpite da vision ainda vale: pular não é negar.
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
    // A ausência é a API: o primeiro passo não oferece voltar porque não há para onde. Antes da
    // #341 a identidade era sempre o passo 0 e isto era sempre `undefined`; agora o passo do nome
    // pode vir antes, e sem isto o tutor que acabou de digitar o nome não teria como corrigir.
    goBack: index > 0 ? goBack : undefined,
    skip,
    answer,
    submitName,
    selectSpecies,
    confirmIdentity,
  };
}

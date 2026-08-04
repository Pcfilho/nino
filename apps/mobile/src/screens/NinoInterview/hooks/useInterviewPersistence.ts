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

/** Mesma primitiva de data LOCAL que `estimatedBirthdate` já usa — nunca `toISOString()`, que
 * vira o dia perto da meia-noite em UTC-3. */
function todayIsoDate(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Persiste o que a entrevista coletou — no PERFIL DO PET e, quando o peso veio DIGITADO, também
 * na curva de peso (`/pets/:id/weights`). Best-effort e nunca bloqueante: o plano de cuidado
 * aparece com ou sem rede. O pet já existe neste ponto do funil (o `useSeedPetFromOnboarding`
 * do `capture.tsx` roda antes de mandar pra cá).
 *
 * O peso tem dois caminhos, e só um dado é fato (#peso-digitado — pedido do Paulo: "por conta
 * das medicações"):
 * - **faixa** ("De 10 a 25 kg"): não é medição, é estimativa. Jogar o meio dela na curva de peso
 *   inventaria um dado clínico que ninguém mediu — só o `sizeCategory` sobrevive.
 * - **número digitado**: é medição de verdade. Vira a PRIMEIRA entrada da curva de peso, com
 *   `measuredAt` = hoje, e o porte sai direto dele (`sizeCategoryForWeightKg`), não da faixa —
 *   que nesse caminho nunca existiu.
 *
 * O que NÃO é persistido, de propósito:
 * - **vacinas**: "em dia / não sei / atrasada" não é uma imunização com tipo e data. Criar linha
 *   na carteira a partir disso seria registro falso. TODO(#346): a resposta só se manifesta no
 *   plano até a carteira de vacinação ganhar um estado "declarado pelo tutor".
 */
export function useInterviewPersistence() {
  const profile = usePetProfile();
  const update = useUpdatePetProfile();
  const petId = profile.data?.id ?? null;
  // Chamado incondicionalmente (regra dos hooks): só dispara de verdade dentro do `if (!petId)`
  // abaixo, que já barra a entrevista inteira quando o perfil ainda não chegou.
  const createWeight = useCreateWeight(petId ?? '');

  // Devolve `true` quando o destino da entrevista ficou resolvido (despachou, ou não havia nada
  // pra despachar). `false` significa "o perfil ainda não chegou" — e a tela precisa saber disso
  // pra tentar de novo quando chegar, em vez de descartar tudo em silêncio.
  return useCallback(
    (answers: InterviewAnswers): boolean => {
      if (!petId) return false;
      const input: UpdatePetProfile = {};
      // #341: o nome só vem preenchido quando o tutor pulou no reveal e respondeu aqui. O pet foi
      // criado com `common.petFallbackName`, então esta é a escrita que o tira do genérico.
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
        // POST à parte, não campo do PATCH: a curva de peso vive fora do perfil, e é a MESMA
        // mutation canônica que a tela `WeightCurve` usa (`useCreateWeight`) — nenhum endpoint
        // novo. `mutate`, mesma trava do PATCH logo abaixo: a devolutiva pro tutor é o plano de
        // cuidado, não a resposta da rede.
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
      // `mutate` (não `mutateAsync`): erro fica no estado da mutation, nunca vira rejeição solta
      // nem trava o plano — o valor da entrevista é a devolutiva, não o POST.
      //
      // Mas "não trava" não pode virar "some sem deixar rastro": DESPACHOU-E-FALHOU é o caso em
      // que o tutor respondeu a entrevista inteira e o perfil não recebeu nada, e ele é
      // invisível na métrica de funil se não for instrumentado. O caso irmão (ainda-não-resolvido)
      // já tinha o seu evento, `nino_interview_persist_deferred`; este é o que faltava.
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

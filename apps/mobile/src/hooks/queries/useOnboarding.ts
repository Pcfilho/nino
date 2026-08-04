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

/**
 * Persiste o nome/espécie coletados no onboarding quando já existe uma sessão autenticada.
 *
 * #341: a espécie **nunca** é perguntada ao tutor — ela é medida na foto pela vision e chega
 * aqui pelo store, que a deriva de `visionIdentity` (escrito por `/capture` a partir do
 * `identity` do poll). Não existe mais um `setSpecies` público: era ele que, sem chamador em
 * produção depois da #337, fazia este seed estourar `missing_species` para sempre em silêncio.
 *
 * O NOME **não** é requisito, e isso é decisão de produto, não conveniência técnica. Pular o nome
 * é caminho de primeira classe (§9.5: o campo nunca foi gate), e o critério de aceite da #341 diz
 * "após o signup o pet é criado de fato". As duas coisas só coexistem se a falta do nome não
 * impedir a criação: exigir um nome digitado pra existir um pet era a mesma cabeça de formulário
 * que a #346 matou, e deixava quem pulou com conta, cartoon e nenhum pet. A espécie sozinha basta.
 */
export function useSeedPetFromOnboarding() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const species = useOnboardingStore((state) => state.species);
  const name = useOnboardingStore((state) => state.petName);
  const profile = usePetProfile();
  const create = useCreatePetProfile();

  return {
    isPending: create.isPending,
    /**
     * @param override espécie (e nome) vindos de FORA do store. O funil não usa: lá a vision
     * acabou de escrever no store e ler dele é correto. Quem usa é a #439, e por um motivo que é
     * de TEMPO, não de gosto: `species` acima é lido no RENDER, então escrever no store e chamar
     * este `seed` no mesmo ciclo pega o valor VELHO — a closure não enxerga a escrita. O repo já
     * conhecia essa armadilha (`app/capture.tsx` separa a escrita da identidade e o seed em
     * efeitos distintos, com comentário dizendo por quê); aqui o acoplamento temporal some por
     * completo em vez de virar uma segunda regra de ordenação que alguém precisa lembrar.
     */
    async seed(override?: { species: Species; name?: string }): Promise<void> {
      if (!user) throw new SeedPetError('unauthenticated');
      const seedSpecies = override?.species ?? species;
      const seedName = override ? (override.name ?? '') : name;
      // A espécie é o ÚNICO requisito duro que sobrou, e ela nunca depende do usuário: vem medida
      // da foto pela vision. Se falta aqui, algo quebrou de verdade (identidade nula no poll +
      // nenhuma segunda foto), e esse é o único caso que merece a tela de erro.
      if (!seedSpecies) throw new SeedPetError('missing_species');
      const existing = profile.data ?? (await profile.refetch()).data;
      if (existing) return;
      await create.mutateAsync({
        // Pulou o nome? O pet nasce mesmo assim, com o mesmo fallback que o resto do funil já
        // usa na copy. Ele não fica órfão de nome pra sempre: a entrevista do Nino (#346) é o
        // próximo passo e pergunta o nome justamente quando ele falta.
        // TODO(#341): o Paulo pode preferir outro destino pra quem pula o nome; hoje vai pra
        // entrevista, que sabe lidar com pet sem nome e agora pergunta.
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

import type { Species } from '@nino/shared';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';

import { curiositySlugForBreed } from '../breedCuriosity';

export interface BreedCuriosityProps {
  /** Palpite de raça da vision, já confirmado (ou descartado) pelo tutor. */
  breed: string | null;
  species: Species | null;
}

/**
 * O slot de curiosidade entre as perguntas da entrevista (#348): cada resposta do tutor volta
 * com algo do Nino, nenhuma pergunta fica sem recompensa.
 *
 * **Degrada em silêncio.** Raça sem curiosidade escrita (ou raça descartada pelo tutor, ou
 * nenhuma raça) devolve `null` — sem card vazio, sem espaço reservado, sem "em breve". O
 * conteúdo é lista curada local; **nenhuma chamada de IA em runtime**.
 */
export function BreedCuriosity({ breed, species }: BreedCuriosityProps) {
  const { t } = useTranslation();
  const slug = curiositySlugForBreed(breed, species);
  if (!slug) return null;

  return (
    <View
      className="rounded-card border border-border bg-mint-soft px-4 py-3"
      style={{ borderCurve: 'continuous' }}
      testID="breed-curiosity"
    >
      {/* `sage-ink` é a tinta verificada em AA sobre `mint-soft` (tokens.js) — o par documentado. */}
      <Text className="text-sm text-sage-ink">{t(`ninoInterview.curiosities.${slug}`)}</Text>
    </View>
  );
}

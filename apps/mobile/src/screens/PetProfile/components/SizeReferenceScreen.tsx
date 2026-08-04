import type { Species } from '@nino/shared';
import { PET_SIZE_CATEGORIES, WEIGHT_BENCHMARK_VERSION, weightBenchmark } from '@nino/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SheetScreen, Text } from '@/components/ui';
import { track } from '@/lib/analytics';

/**
 * Referência de porte (#573) — o que "pequeno/médio/grande" significa em quilos.
 *
 * Rota `formSheet` `/size-reference`, não componente com prop `visible`: `docs/design/navegacao.md`
 * §4.2 fixa a rota como DEFAULT do balde 3, e a exceção de overlay existe só para sheet que
 * sobrevive à troca de rota (o de dose, #380). Este nasce de um toque na própria tela, então não
 * se qualifica. A apresentação mora em `src/app/_layout.tsx` (regra 8, CLAUDE.md).
 *
 * ⚠️ As faixas vêm de `weightBenchmark()` — a MESMA função que a curva de peso consome, versionada
 * como `nino-static-species-size-v1`. Copiar os números para cá (ou para a i18n) faria a
 * referência do perfil divergir em silêncio da referência da curva no dia em que a tabela mudar:
 * o tutor leria 25 a 45 kg aqui e outra coisa lá, sem nada quebrando. A `docs/research/
 * care-defaults-especie-fase.md` traz uma tabela PARECIDA e divergente (um quarto porte "Gigante",
 * e linhas de gato que não batem) — a divergência é decisão do dono do produto, e até ela existir o
 * código shipado e versionado é a fonte única.
 */
export function SizeReferenceScreen() {
  const { t } = useTranslation();
  const { species: rawSpecies } = useLocalSearchParams<{ species?: string }>();
  const species: Species = rawSpecies === 'cat' ? 'cat' : 'dog';

  useEffect(() => {
    track('pet_size_reference_opened', { species, source: 'pet_profile' });
  }, [species]);

  return (
    <SheetScreen testID="size-reference-screen">
      <Text role="heading">{t('petProfile.size.referenceTitle')}</Text>
      {PET_SIZE_CATEGORIES.map((size) => (
        <View
          key={size}
          className="flex-row items-center justify-between"
          testID={`size-reference-${size}`}
        >
          <Text className="font-semibold">{t(`petProfile.size.${size}`)}</Text>
          <Text>{t('petProfile.size.referenceRange', weightBenchmark(species, size))}</Text>
        </View>
      ))}
      <Text role="caption">
        {t('petProfile.size.referenceDisclaimer', { version: WEIGHT_BENCHMARK_VERSION })}
      </Text>
    </SheetScreen>
  );
}

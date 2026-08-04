import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui';
import type { useGeneration } from '@/hooks/useGeneration';
import { classifyGenerationError } from '@/lib/generationErrors';

// #387 · PRIMEIRA INTEGRAÇÃO DE USO do set de emojis prevista na spec-10 §6 (ordem: rating do
// reveal → 404/erro → EmptyState compact). O rating do reveal já usa o mesmo padrão em
// `SingleReveal.tsx` (RATING_STICKERS), então isto é cópia de padrão existente, não invenção.
//
// O pedido do Paulo no gate de 2026-07-22 ("que tal tirar a borda lateral vermelha, deixar mais
// arredondado e adicionar um sticker emoji do Nino com uma cara que se liga a erro?") é, sem que
// ele soubesse, exatamente o que a spec-10 §3 já prescrevia: "erro de sistema recuperável →
// concerned → nunca culpa; fato + retry". O nome do arquivo é PT e o estado no contrato é EN — o
// pareamento é o que a #265 registrou.
//
// Por que este aviso NÃO é o `Banner` do DS (que é o destino canônico dos avisos inline,
// `padroes-de-tela.md` §7): o `Banner` desenha um SFSymbol como rosto, e o gate do Paulo pediu
// exatamente o contrário aqui — o rosto do Nino no lugar do ícone genérico. Trocar por `Banner`
// devolveria o triângulo de alerta que o #387 tirou. O `Banner` cobre os outros avisos desta tela
// (permissão negada, seed falho, rating do set); este é a exceção declarada, com dono.
const ERROR_STICKER = require('../../../../assets/emoji/nino-emoji-preocupado.png') as ImageSource;
// spec-10 §4 fixa 24pt como PISO de legibilidade. 32 dá folga sem competir com a copy (o rating do
// reveal usa 48, mas lá o sticker É o controle; aqui ele acompanha uma linha de texto).
const STICKER_SIZE = 32;

export function GenerationErrorBanner({
  error,
  onRetry,
}: {
  error: NonNullable<ReturnType<typeof useGeneration>['error']>;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  // #515: `entering={FadeIn}` (LayoutAnimations do Reanimated) deixava o `Image` do sticker
  // pintado em branco — o slot de 32pt nascia reservado, mas o pixel não chegava. É categoria
  // documentada (expo/expo#23407): expo-image sob animação de ENTRADA via Reanimated. O rating
  // do reveal (`SingleReveal.tsx`, mesmo emoji set) anima opacidade via `useAnimatedStyle` +
  // `withTiming` em vez de `entering`, e pinta normal — é esse padrão que o banner copia aqui.
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 150 });
  }, [opacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={fadeStyle}>
      <Pressable
        accessibilityRole="button"
        testID="generation-error-banner"
        onPress={onRetry}
        className="flex-row items-center rounded-card bg-muted px-3 py-2.5"
        style={{ borderCurve: 'continuous' }}
      >
        <Image
          testID="generation-error-banner-sticker"
          source={ERROR_STICKER}
          style={{ width: STICKER_SIZE, height: STICKER_SIZE }}
          contentFit="contain"
          accessibilityElementsHidden
        />
        <Text className="ml-2 flex-1 text-sm text-foreground">
          {t(classifyGenerationError(error))}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

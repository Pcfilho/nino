import type { NinoPose } from '@nino/shared';
import { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Avatar, Text } from '@/components/ui';
import { useReduceMotion } from '@/hooks/useReduceMotion';

// spec-05 §3, a regra de CUSTO: o preview é feito de ARQUÉTIPOS, nunca do pet do tutor. Gerar
// imagem do pet real para vender assinatura queimaria IA antes da receita, que é o oposto do
// princípio-mãe de `docs/product/monetization.md` (paywall = defesa de custo de IA). Os Arquétipos
// são assets que já vieram com o app: custo marginal ZERO por usuário.
//
// Os três estados são os que o app já tem arte para mostrar. A "fantasia sazonal" que a spec cita
// no terceiro slot NÃO tem asset neste repo (só existem as poses do mascote), então o terceiro
// slot é `resting` — o dia comum. Trocar por fantasia é acrescentar arte, não código.
const PREVIEW_POSES: readonly NinoPose[] = ['happy', 'celebrating', 'resting'];

const TILE_SIZE = 104;
const ENTRANCE_MS = 250;
const STAGGER_MS = 80;
const RISE_DISTANCE = 8;

/**
 * A faixa de preview do paywall (spec-05 §2) — o vão vazio de um terço de tela vira palco.
 *
 * Sem autoplay e sem carrossel automático (spec-05 §4): rolagem horizontal manual. Movimento
 * fabricado numa tela de conversão é a fronteira do dark pattern, e o que a ADR 0007 §3 libera é
 * apelo emocional HONESTO — mostrar o que existe no produto, não simular urgência.
 */
export function ArchetypePreview({ caption }: { caption: string }) {
  return (
    <View className="gap-2" testID="paywall-preview">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-3"
      >
        {PREVIEW_POSES.map((pose, index) => (
          <PreviewTile key={pose} pose={pose} index={index} />
        ))}
      </ScrollView>
      <Text role="caption">{caption}</Text>
    </View>
  );
}

function PreviewTile({ pose, index }: { pose: NinoPose; index: number }) {
  const reduceMotion = useReduceMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    // Uma vez, na entrada — `withDelay` escalonado por slot (spec-05 §4). Nada repete: o que
    // repete vira animação de vitrine, e vitrine que pisca é pressão, não convite.
    progress.value = withDelay(index * STAGGER_MS, withTiming(1, { duration: ENTRANCE_MS }));
  }, [index, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * RISE_DISTANCE }],
  }));

  return (
    <Animated.View style={style}>
      <View
        testID={`paywall-preview-${pose}`}
        className="items-center justify-center rounded-card bg-mint-soft p-3"
        style={{ borderCurve: 'continuous' }}
      >
        {/* `Avatar` sem `uri` cai no Arquétipo (mascote de marca) — é o caminho que o design
            system já abençoa para mostrar o Nino sem fala (`components/ui/Avatar.tsx`), e o que
            mantém esta tela fora da lista de importadores de `NinoMascot`. */}
        <Avatar size={TILE_SIZE} fallbackPose={pose} />
      </View>
    </Animated.View>
  );
}

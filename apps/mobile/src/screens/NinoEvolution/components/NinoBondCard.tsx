import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { StatusChip, Text } from '@/components/ui';
// Caminho direto, NUNCA o barrel `@/components/ui` — o porquê está no topo de `NinoMascot.tsx`.
import { NinoMascot } from '@/components/ui/NinoMascot';
import { colors, radius } from '@/constants/tokens';
import { useDailyDigest } from '@/hooks/queries/useDailyDigest';
import { useNinoEvolution } from '@/hooks/queries/useNinoEvolution';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { localDate } from '@/screens/DailyDigest/hooks/localDate';
import { bondConcernFrom, isNightWindow, resolveBondExpression } from '../hooks/bondFace';

const CARD_RADIUS = parseInt(radius.card, 10);
// borderCurve não tem equivalente NativeWind (mesmo padrão de Card.tsx/FloatingSurface.tsx).
// Compartilhado pelos dois ramos sólidos (glow e resting/paused, #246): raio + squircle são a
// mesma anatomia física, só a cor de preenchimento muda (gradient vs. bg-card via className).
const glowCardStyle = {
  borderRadius: CARD_RADIUS,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
// ~120deg do protótipo (aconchego-morno-v2-final.html:400) traduzido pra start/end fracionário.
const GLOW_GRADIENT_START = { x: 0, y: 0.2 };
const GLOW_GRADIENT_END = { x: 1, y: 0.8 };

// O mascote do card é AVATAR de vínculo, não anfitrião: `docs/design/components/nino-guide.md`
// §6 lista o NinoBondCard entre os usos legítimos fora das faixas de guia (88/160/176-234),
// junto do avatar do Dr. Pet. 72pt é o tamanho que passou no gate do #246.
const MASCOT_SIZE_ROW = 72;
// Palco: o número da faixa `stage` do canon, e dentro dos 140-160pt que a spec-11 §10 exige do
// mascote da Hoje all-done. Um literal só, porque o palco da Hoje e o da tela do Nino têm que
// ter a mesma presença.
const MASCOT_SIZE_STAGE = 160;

export type NinoBondCardVariant = 'row' | 'stage';

export interface NinoBondCardProps {
  petId: string;
  /** @default true */
  interactive?: boolean;
  /** `stage` é o herói do palco (spec-11 §2/§4); `row` é o card de sempre. @default 'row' */
  variant?: NinoBondCardVariant;
}

/**
 * O card do vínculo — e a ÚNICA casa da cara do Nino.
 *
 * Ele mesmo busca o digest de hoje (a query é a mesma da tela Hoje, então o React Query
 * deduplica e não há requisição a mais lá) porque `concerned` é gatilho de DADO, não de tela:
 * se cada tela resolvesse a expressão por conta própria, o tutor veria o Nino preocupado no
 * "Hoje" e sorrindo na tela do vínculo, com a mesma dose atrasada nas duas.
 */
export function NinoBondCard({ petId, interactive = true, variant = 'row' }: NinoBondCardProps) {
  const { t } = useTranslation();
  const evolution = useNinoEvolution(petId);
  const digest = useDailyDigest(petId, localDate());
  const lastTrackedCare = useRef<number | null>(null);

  useEffect(() => {
    if (!evolution.data || evolution.data.expression === 'resting') return;
    if (lastTrackedCare.current === evolution.data.careCount) return;
    lastTrackedCare.current = evolution.data.careCount;
    track('nino_evolved', {
      trigger: evolution.data.latestCareType,
      care_count: evolution.data.careCount,
      milestone: evolution.data.milestone,
    });
  }, [evolution.data]);

  if (!evolution.data) return null;

  const now = new Date();
  const concern = bondConcernFrom(digest.data?.items, now);
  const expression = resolveBondExpression({
    expression: evolution.data.expression,
    concerned: concern !== null,
    night: isNightWindow(now),
  });
  const concernLabel = !concern
    ? null
    : concern.kind === 'dose'
      ? t('ninoEvolution.concern.dose', { time: concern.time })
      : // Vacina vencida ou vencendo hoje não tem contagem: "vence em 0 dias" é a frase que um
        // plural mal resolvido produz, e ela lê como bug (#248 pelo outro lado).
        concern.days <= 0
        ? t('ninoEvolution.concern.vaccineDue', { name: concern.name })
        : t('ninoEvolution.concern.vaccine', { name: concern.name, count: concern.days });

  // Tom verde-sálvia do protótipo (#227, gap analysis da Lupa no #223) quando o Nino está bem
  // cuidado — reforça a cor semântica "em dia"/confiança em vez do card neutro de sempre.
  // `concerned` fica de fora: spec-08 §1 manda o card ficar neutro-quente, NUNCA vermelho e
  // nunca festivo, quando há um cuidado esperando.
  const glowing = expression === 'happy' || expression === 'celebrating';
  const stage = variant === 'stage';

  const centered = stage ? 'text-center' : undefined;
  const body = (
    <View className={stage ? 'items-center gap-2' : 'flex-1 gap-1'}>
      <Text role="heading" className={centered}>
        {t(`ninoEvolution.${expression}.title`)}
      </Text>
      <Text className={cn('text-sm text-ink-soft', centered)}>
        {t(`ninoEvolution.${expression}.body`)}
      </Text>
      {concernLabel ? (
        // A saliência médica mora AQUI, no chip, nunca na cara do Nino (ADR 0007 regra 2 +
        // spec-08 §1: "chip âmbar com o fato"). `due_soon` é a única linha âmbar do StatusChip.
        <StatusChip status="due_soon" label={concernLabel} testID="nino-bond-card-concern" />
      ) : null}
      {evolution.data.milestone > 0 ? (
        <Text className="mt-1 text-xs font-semibold text-ink-soft">
          {t('ninoEvolution.milestone', { count: evolution.data.milestone })}
        </Text>
      ) : null}
      {evolution.data.paused ? (
        // `paused` é estado de EVOLUÇÃO, não expressão (spec-08 §1): coexiste com a cara que
        // estiver ativa e aparece só como texto. Acolhimento na volta, nunca cobrança — é a
        // regra 1 da ADR 0007 escrita em copy.
        <View testID="nino-bond-card-paused" className={stage ? 'items-center' : undefined}>
          <Text className={cn('text-xs font-semibold', centered)}>
            {t('ninoEvolution.paused.title')}
          </Text>
          <Text className={cn('text-xs text-ink-soft', centered)}>
            {t('ninoEvolution.paused.body')}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const cardBody = (
    <View className={stage ? 'items-center gap-3 p-5' : 'flex-row items-center gap-3 p-4'}>
      <NinoMascot
        size={stage ? MASCOT_SIZE_STAGE : MASCOT_SIZE_ROW}
        // `sleeping-zzz` é a variante de asset que o gate de arte de 2026-07-21 (decisão (c),
        // #262) reservou para ESTE card — o resto do app usa `sleeping` sem os zzz.
        pose={expression === 'sleeping' ? 'sleeping-zzz' : expression}
      />
      {body}
    </View>
  );

  // Sherlock/#234 (B3) + #246: núcleo emocional é "quente/opaco" em TODO estado (doutrina
  // aprovada pelo Paulo 19/07, docs/design/native-ios-liquid-glass.md §4: "mascote/telas
  // emocionais (o Nino é quente/opaco)" — glass é só camada flutuante, nunca chrome do
  // mascote). Feliz/celebrando usa gradient sólido de duas cores; os demais usam a mesma
  // anatomia de superfície sólida dos cards de conteúdo (bg-card + border, ver Card.tsx) — os
  // dois ramos têm que continuar solid View, nunca FloatingSurface/GlassView.
  const content = glowing ? (
    <View style={glowCardStyle} testID="nino-bond-card-glow">
      <LinearGradient
        colors={[colors['mint-glow-start'], colors['mint-glow-end']]}
        start={GLOW_GRADIENT_START}
        end={GLOW_GRADIENT_END}
        style={StyleSheet.absoluteFill}
      />
      {cardBody}
    </View>
  ) : (
    <View
      className="border border-border bg-card"
      style={glowCardStyle}
      testID="nino-bond-card-solid"
    >
      {cardBody}
    </View>
  );

  if (!interactive) return content;
  return (
    <Pressable
      accessibilityLabel={t('ninoEvolution.screenTitle')}
      accessibilityRole="button"
      testID="nino-bond-card"
      onPress={() => {
        track('nino_bond_opened', { pet_id: petId });
        router.push({ pathname: '/nino-evolution', params: { petId } });
      }}
    >
      {content}
    </Pressable>
  );
}

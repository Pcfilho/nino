import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { StatusChip, Text } from '@/components/ui';
import { NinoMascot } from '@/components/ui/NinoMascot';
import { colors, radius } from '@/constants/tokens';
import { useDailyDigest } from '@/hooks/queries/useDailyDigest';
import { useNinoEvolution } from '@/hooks/queries/useNinoEvolution';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { localDate } from '@/screens/DailyDigest/hooks/localDate';
import { bondConcernFrom, isNightWindow, resolveBondExpression } from '../hooks/bondFace';

const CARD_RADIUS = parseInt(radius.card, 10);
const glowCardStyle = {
  borderRadius: CARD_RADIUS,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
const GLOW_GRADIENT_START = { x: 0, y: 0.2 };
const GLOW_GRADIENT_END = { x: 1, y: 0.8 };

const MASCOT_SIZE_ROW = 72;
const MASCOT_SIZE_STAGE = 160;

export type NinoBondCardVariant = 'row' | 'stage';

export interface NinoBondCardProps {
  petId: string;
  interactive?: boolean;
  variant?: NinoBondCardVariant;
}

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
      :
        concern.days <= 0
        ? t('ninoEvolution.concern.vaccineDue', { name: concern.name })
        : t('ninoEvolution.concern.vaccine', { name: concern.name, count: concern.days });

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
        <StatusChip status="due_soon" label={concernLabel} testID="nino-bond-card-concern" />
      ) : null}
      {evolution.data.milestone > 0 ? (
        <Text className="mt-1 text-xs font-semibold text-ink-soft">
          {t('ninoEvolution.milestone', { count: evolution.data.milestone })}
        </Text>
      ) : null}
      {evolution.data.paused ? (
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
        pose={expression === 'sleeping' ? 'sleeping-zzz' : expression}
      />
      {body}
    </View>
  );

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

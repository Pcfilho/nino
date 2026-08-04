import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

import { calendarDaysBetween } from '../hooks/localDate';
import type { NextCare } from '../hooks/useNextCare';

function timeLabel(at: Date): string {
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

export interface NextCareCardProps {
  care: NextCare;
  onPress: () => void;
  now?: Date;
  testID?: string;
}

/**
 * "Próximo cuidado" — INFORMAÇÃO, não tarefa (spec-11 §5): sem checkbox, sem CTA laranja, sem
 * urgência. Se fosse urgente, o digest teria devolvido `pending` e o Nino estaria `concerned`;
 * a precedência da spec-08 já decidiu isso antes deste card existir.
 *
 * O chevron não é enfeite: é o atalho para a superfície dona (carteira/agenda), e sem ele o card
 * viraria aviso mudo (§10). Não é `ListItem` porque a anatomia da spec pede tile de 46pt e
 * legenda ACIMA do fato — duas coisas que a linha de lista não expressa.
 */
export function NextCareCard({
  care,
  onPress,
  now = new Date(),
  testID = 'daily-digest-next-care',
}: NextCareCardProps) {
  const { t } = useTranslation();
  const days = calendarDaysBetween(now, care.at);
  const withTime = care.kind === 'medication';
  const when =
    days <= 0
      ? t(withTime ? 'dailyDigest.nextCare.timeToday' : 'dailyDigest.nextCare.dayToday', {
          time: timeLabel(care.at),
        })
      : days === 1
        ? t(withTime ? 'dailyDigest.nextCare.timeTomorrow' : 'dailyDigest.nextCare.dayTomorrow', {
            time: timeLabel(care.at),
          })
        : t(withTime ? 'dailyDigest.nextCare.timeInDays' : 'dailyDigest.nextCare.dayInDays', {
            count: days,
            time: timeLabel(care.at),
          });

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-card border border-border bg-card p-4"
      style={{ borderCurve: 'continuous' }}
    >
      {/* Ícone-tile de 46pt (spec-11 §5) — a mesma medida do slot compacto de identidade já
          usada no EmptyState e no avatar do Dr. Pet. */}
      <View className="h-[46px] w-[46px] items-center justify-center rounded-full bg-muted">
        <SFSymbol
          name={care.kind === 'medication' ? 'pills.fill' : 'syringe'}
          size={22}
          color={colors['ink-soft']}
        />
      </View>
      <View className="flex-1">
        <Text className="text-xs text-ink-soft">{t('dailyDigest.nextCare.caption')}</Text>
        <Text className="mt-1 text-sm" testID={`${testID}-fact`}>
          {t('dailyDigest.nextCare.fact', { name: care.name, when })}
        </Text>
      </View>
      <SFSymbol name="chevron.right" size={15} color={colors['ink-mute']} />
    </Pressable>
  );
}

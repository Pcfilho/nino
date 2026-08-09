import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';

export type AllDoneSealVariant = 'day' | 'freeDay' | 'night';

export interface AllDoneSealProps {
  variant: AllDoneSealVariant;
  confirmedToday: number;
  testID?: string;
}

export function AllDoneSeal({
  variant,
  confirmedToday,
  testID = 'daily-digest-seal',
}: AllDoneSealProps) {
  const { t } = useTranslation();
  const title =
    variant === 'night'
      ? t('dailyDigest.allDone.nightTitle')
      : variant === 'freeDay'
        ? t('dailyDigest.allDone.freeDayTitle')
        : t('dailyDigest.allDone.title');

  return (
    <View
      testID={testID}
      className="flex-row items-center gap-3 rounded-card bg-mint-soft px-4 py-3"
      style={{ borderCurve: 'continuous' }}
    >
      <SFSymbol name="checkmark.seal.fill" size={22} color={colors.confirm} />
      <View className="flex-1">
        <Text role="heading">{title}</Text>
        {variant === 'day' ? (
          <Text className="mt-1 text-xs text-sage-ink" testID={`${testID}-count`}>
            {t('dailyDigest.allDone.count', { count: confirmedToday })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

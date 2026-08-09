import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Text } from '@/components/ui';

export type DayPeriod = 'morning' | 'afternoon' | 'evening';

const AFTERNOON_STARTS_AT = 12;
const EVENING_STARTS_AT = 18;

export function dayPeriodFor(now: Date): DayPeriod {
  const hour = now.getHours();
  if (hour < AFTERNOON_STARTS_AT) return 'morning';
  if (hour < EVENING_STARTS_AT) return 'afternoon';
  return 'evening';
}

export interface DigestGreetingProps {
  period: DayPeriod;
  fact: string;
  testID?: string;
}

export function DigestGreeting({
  period,
  fact,
  testID = 'daily-digest-greeting',
}: DigestGreetingProps) {
  const { t } = useTranslation();

  return (
    <View className="gap-2" testID={testID}>
      <Text role="title">{t(`dailyDigest.greeting.${period}`)}</Text>
      <Text className="text-sm text-ink-soft" testID={`${testID}-fact`}>
        {fact}
      </Text>
    </View>
  );
}

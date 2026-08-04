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
  /** O fato do dia, já resolvido pela tela — muda com o estado do digest (spec-11 §3). */
  fact: string;
  testID?: string;
}

/**
 * A saudação por período que substitui o par estático título/subtítulo em TODOS os estados
 * (spec-11 §3), e o cabeçalho desenhado que faz `/daily-digest` dispensar o header nativo
 * (`docs/design/navegacao.md` §4.3 — ligar o do sistema empilharia dois títulos).
 *
 * A spec pede "{período}, {tutor}" quando o Clerk fornecer o nome. O `AuthProvider` deste app
 * expõe só `{ id }`, e a própria spec proíbe placeholder — então hoje a saudação é só o período.
 * Trazer o nome é mexer no contrato do provider, não nesta tela.
 */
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

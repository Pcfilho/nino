import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import { FloatingSurface, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { petVoiceKey } from '@/lib/petVoice';

import type { DailyDigestReminder } from '../hooks/useDailyDigestReminder';

export interface DigestReminderCardProps {
  reminder: DailyDigestReminder;
  petVoiceEnabled: boolean;
}

/**
 * O lembrete único diário, intocado pela spec-11 (§2: "existente, mantém como está") — inclusive
 * a superfície flutuante, que é a única do palco: ele não é conteúdo do dia, é um controle que
 * paira sobre o resumo.
 */
export function DigestReminderCard({ reminder, petVoiceEnabled }: DigestReminderCardProps) {
  const { t } = useTranslation();
  const title = t(petVoiceKey('dailyDigest.reminderTitle', petVoiceEnabled));

  return (
    <FloatingSurface testID="daily-digest-reminder-card">
      <View className="p-4">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 gap-1">
            <Text className="font-semibold">{title}</Text>
            <Text className="text-sm text-ink-soft">
              {t(petVoiceKey('dailyDigest.reminderBody', petVoiceEnabled))}
            </Text>
          </View>
          <Switch
            accessibilityLabel={title}
            testID="daily-digest-reminder-toggle"
            disabled={reminder.busy}
            value={reminder.enabled}
            onValueChange={(value) => void reminder.toggle(value)}
            trackColor={{ false: colors.border, true: colors.mint }}
            thumbColor={colors.card}
          />
        </View>
      </View>
    </FloatingSurface>
  );
}

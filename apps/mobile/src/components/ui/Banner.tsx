import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

export type BannerTone = 'info' | 'attention' | 'error' | 'success';

interface Tone {
  container: string;
  text: string;
  icon: SFSymbolName;
  iconColor: string;
}

const TONES: Record<BannerTone, Tone> = {
  info: {
    container: 'border-ink-mute bg-secondary',
    text: 'text-foreground',
    icon: 'info.circle.fill',
    iconColor: colors['ink-soft'],
  },
  attention: {
    container: 'border-accent bg-accent',
    text: 'text-accent-foreground',
    icon: 'exclamationmark.triangle.fill',
    iconColor: colors['accent-foreground'],
  },
  error: {
    container: 'border-destructive bg-muted',
    text: 'text-foreground',
    icon: 'exclamationmark.circle.fill',
    iconColor: colors.destructive,
  },
  success: {
    container: 'border-mint bg-mint-soft',
    text: 'text-sage-ink',
    icon: 'checkmark.circle.fill',
    iconColor: colors['sage-ink'],
  },
};

export interface BannerProps {
  tone: BannerTone;
  message: string;
  title?: string;
  action?: { label: string; onPress: () => void };
  testID: string;
}

export function Banner({ tone, message, title, action, testID }: BannerProps) {
  const { container, text, icon, iconColor } = TONES[tone];

  return (
    <View
      testID={testID}
      className={cn('gap-2 rounded-card border p-4', container)}
      style={{ borderCurve: 'continuous' }}
    >
      <View className="flex-row items-start gap-2">
        <SFSymbol name={icon} size={19} color={iconColor} />
        <View className="flex-1 gap-2">
          {title ? (
            <Text testID={`${testID}-title`} className={cn('font-semibold', text)}>
              {title}
            </Text>
          ) : null}
          <Text testID={`${testID}-message`} className={cn('text-sm', text)}>
            {message}
          </Text>
        </View>
      </View>
      {action ? (
        <Pressable
          testID={`${testID}-action`}
          accessibilityRole="button"
          hitSlop={12}
          onPress={action.onPress}
          className="self-start"
        >
          <Text className={cn('text-sm font-semibold', text)}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

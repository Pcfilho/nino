import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { ChatMessage } from '@nino/shared';

import { Text } from '@/components/ui';
import { colors, radius } from '@/constants/tokens';

export interface ChatBubbleProps {
  message: ChatMessage;
}

const USER_GRADIENT_START = { x: 0, y: 0 };
const USER_GRADIENT_END = { x: 1, y: 1 };

const RADIUS_LARGE = parseInt(radius.xl, 10);
const RADIUS_SMALL = 7;

const ASSISTANT_BUBBLE_STYLE = {
  borderTopLeftRadius: RADIUS_LARGE,
  borderTopRightRadius: RADIUS_LARGE,
  borderBottomRightRadius: RADIUS_LARGE,
  borderBottomLeftRadius: RADIUS_SMALL,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
const USER_BUBBLE_STYLE = {
  borderTopLeftRadius: RADIUS_LARGE,
  borderTopRightRadius: RADIUS_LARGE,
  borderBottomLeftRadius: RADIUS_LARGE,
  borderBottomRightRadius: RADIUS_SMALL,
  borderCurve: 'continuous' as const,
  overflow: 'hidden' as const,
};
const BUBBLE_PADDING = { paddingHorizontal: 16, paddingVertical: 12 };

export function ChatBubble({ message }: ChatBubbleProps) {
  const { t } = useTranslation();
  const isUser = message.role === 'user';
  const failed = message.status === 'failed';

  const bubbleContent = failed ? (
    <Text className="text-sm text-destructive">{t('drPet.failed')}</Text>
  ) : (
    <Text className={isUser ? 'text-primary-foreground' : 'text-foreground'}>{message.content}</Text>
  );

  if (isUser) {
    return (
      <View className="max-w-[80%] self-end" style={USER_BUBBLE_STYLE}>
        <LinearGradient
          colors={[colors['primary-gradient-start'], colors.primary]}
          start={USER_GRADIENT_START}
          end={USER_GRADIENT_END}
          style={BUBBLE_PADDING}
          testID={`dr-pet-message-${message.id}`}
        >
          {bubbleContent}
        </LinearGradient>
      </View>
    );
  }

  return (
    <View
      className="max-w-[80%] self-start border border-sage/40 bg-card px-4 py-3"
      style={ASSISTANT_BUBBLE_STYLE}
      testID={`dr-pet-message-${message.id}`}
    >
      {bubbleContent}
    </View>
  );
}

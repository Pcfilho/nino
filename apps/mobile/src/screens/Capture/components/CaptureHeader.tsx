import { Pressable, View } from 'react-native';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

interface CaptureHeaderProps {
  showExit: boolean;
  showTitle: boolean;
  onExit: () => void;
  exitLabel: string;
  title: string;
}

export function CaptureHeader({
  showExit,
  showTitle,
  onExit,
  exitLabel,
  title,
}: CaptureHeaderProps) {
  if (!showExit && !showTitle) return null;
  return (
    <View className="flex-row items-center" testID="capture-header">
      {showExit ? (
        <Pressable
          testID="capture-exit"
          accessibilityRole="button"
          accessibilityLabel={exitLabel}
          onPress={onExit}
          className="-ml-2 flex-row items-center gap-2 rounded-full px-2 py-1"
        >
          <SFSymbol name="xmark" color={colors['muted-foreground']} />
          <Text className="text-sm font-semibold text-muted-foreground">{exitLabel}</Text>
        </Pressable>
      ) : null}
      {showTitle ? (
        <Text testID="capture-title" role="title" className={cn(showExit && 'flex-1 text-center')}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

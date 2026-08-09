import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

const TOUCH_TARGET_SLOP = 4;

export interface ChipProps {
  testID: string;
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: SFSymbolName;
}

export function Chip({ testID, label, selected = false, onPress, icon }: ChipProps) {
  const className = cn(
    'flex-row items-center gap-2 self-start rounded-full border px-4 py-2',
    selected ? 'border-accent bg-accent' : 'border-border bg-muted',
  );
  const labelClassName = cn('text-sm', selected ? 'text-accent-foreground' : 'text-foreground');
  const iconColor = selected ? colors['accent-foreground'] : colors.foreground;

  const content = (
    <>
      {icon ? <SFSymbol name={icon} size={16} color={iconColor} /> : null}
      <Text className={labelClassName}>{label}</Text>
    </>
  );

  if (!onPress) {
    return (
      <View testID={testID} className={className}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={TOUCH_TARGET_SLOP}
      onPress={onPress}
      className={className}
    >
      {content}
    </Pressable>
  );
}

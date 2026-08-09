import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

const MIN_TOUCH_TARGET = 'min-h-[44px]';

export interface ListItemProps {
  testID: string;
  title: string;
  subtitle?: string;
  icon?: SFSymbolName;
  status?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
}

export function ListItem({
  testID,
  title,
  subtitle,
  icon,
  status,
  onPress,
  chevron,
  destructive = false,
}: ListItemProps) {
  const pressable = Boolean(onPress);
  const showChevron = chevron ?? pressable;

  const content = (
    <>
      {icon ? (
        <SFSymbol
          name={icon}
          size={20}
          color={destructive ? colors.destructive : colors['ink-soft']}
        />
      ) : null}
      <View className="flex-1">
        <Text
          numberOfLines={1}
          className={cn('font-semibold', destructive ? 'text-destructive' : 'text-foreground')}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text testID={`${testID}-subtitle`} numberOfLines={2} className="mt-1 text-xs text-ink-soft">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {status}
      {showChevron ? (
        <View testID={`${testID}-chevron`}>
          <SFSymbol name="chevron.right" size={15} color={colors['ink-mute']} />
        </View>
      ) : null}
    </>
  );

  const className = cn(MIN_TOUCH_TARGET, 'flex-row items-center gap-2 px-4 py-3');

  if (!pressable) {
    return (
      <View testID={testID} className={className}>
        {content}
      </View>
    );
  }

  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} className={className}>
      {content}
    </Pressable>
  );
}

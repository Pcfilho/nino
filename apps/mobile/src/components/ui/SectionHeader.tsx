import { Pressable, View } from 'react-native';

import { Text } from './Text';

export interface SectionHeaderProps {
  title: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

export function SectionHeader({ title, action, testID }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-2" testID={testID}>
      <Text className="flex-1 text-xl font-semibold">{title}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          testID={testID ? `${testID}-action` : undefined}
          onPress={action.onPress}
          hitSlop={8}
        >
          <Text className="text-sm font-medium">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

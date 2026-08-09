import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/constants/tokens';

import { Text } from './Text';

export interface LoadingProps {
  testID: string;
  label?: string;
  size?: 'small' | 'large';
}

export function Loading({ testID, label, size = 'small' }: LoadingProps) {
  return (
    <View testID={testID} className="items-center justify-center gap-2">
      <ActivityIndicator testID={`${testID}-indicator`} size={size} color={colors.primary} />
      {label ? (
        <Text testID={`${testID}-label`} className="text-sm text-ink-soft">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui';

export interface FormFieldProps {
  label: string;
  action?: ReactNode;
  testID?: string;
  children: ReactNode;
}

export function FormField({ label, action, testID, children }: FormFieldProps) {
  return (
    <View className="gap-2" testID={testID}>
      {action ? (
        <View className="flex-row items-center gap-2">
          <Text role="label">{label}</Text>
          {action}
        </View>
      ) : (
        <Text role="label">{label}</Text>
      )}
      {children}
    </View>
  );
}

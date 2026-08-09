import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from '@/lib/cn';

export interface SheetScreenProps {
  testID?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

const BOTTOM_PADDING = 32;

export function SheetScreen({ testID, children, footer, className }: SheetScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      testID={testID}
      className={cn('gap-3 px-6 pt-4', className)}
      style={{ paddingBottom: insets.bottom + BOTTOM_PADDING }}
    >
      {children}
      {footer ? <View className="gap-2">{footer}</View> : null}
    </View>
  );
}

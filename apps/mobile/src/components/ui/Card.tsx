import { View, type ViewProps } from 'react-native';
import { cn } from '@/lib/cn';

export function Card({ className, style, ...rest }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn('rounded-card border border-border bg-card p-4', className)}
      style={[{ borderCurve: 'continuous' }, style]}
      {...rest}
    />
  );
}

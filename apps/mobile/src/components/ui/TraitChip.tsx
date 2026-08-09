import { Pressable } from 'react-native';

import { cn } from '@/lib/cn';

import { Text } from './Text';

export interface TraitChipProps {
  label: string;
  kept: boolean;
  onToggle: () => void;
  testID: string;
}

export function TraitChip({ label, kept, onToggle, testID }: TraitChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: kept }}
      testID={testID}
      onPress={onToggle}
      className={cn(
        'rounded-pill border px-4 py-2',
        kept ? 'border-primary bg-card' : 'border-border bg-muted'
      )}
    >
      <Text className={cn('text-sm', kept ? 'font-semibold text-foreground' : 'text-ink-mute')}>
        {label}
      </Text>
    </Pressable>
  );
}

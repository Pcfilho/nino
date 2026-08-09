import { View } from 'react-native';

import { cn } from '@/lib/cn';

import { Text } from './Text';

export type StatusChipStatus = 'up_to_date' | 'due_soon' | 'overdue' | 'not_registered';

interface Tone {
  container: string;
  label: string;
  dot: string | null;
}

const TONES: Record<StatusChipStatus, Tone> = {
  up_to_date: { container: 'bg-mint-soft', label: 'text-sage-ink', dot: 'bg-success' },
  due_soon: { container: 'bg-accent', label: 'text-foreground', dot: null },
  overdue: { container: 'bg-muted', label: 'font-semibold text-foreground', dot: 'bg-destructive' },
  not_registered: { container: 'bg-muted', label: 'text-ink-soft', dot: null },
};

export interface StatusChipProps {
  status: StatusChipStatus;
  label: string;
  testID?: string;
}

export function StatusChip({ status, label, testID }: StatusChipProps) {
  const tone = TONES[status];

  return (
    <View
      testID={testID}
      className={cn('flex-row items-center gap-2 self-start rounded-full px-3 py-1', tone.container)}
    >
      {tone.dot ? (
        <View
          testID={testID ? `${testID}-dot` : undefined}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          className={cn('h-[6px] w-[6px] rounded-full', tone.dot)}
        />
      ) : null}
      <Text className={cn('text-xs', tone.label)}>{label}</Text>
    </View>
  );
}

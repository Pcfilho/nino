import { Pressable } from 'react-native';

import { cn } from '@/lib/cn';

import { Text } from './Text';

export interface TraitChipProps {
  label: string;
  kept: boolean;
  onToggle: () => void;
  testID: string;
}

/**
 * Ficha de característica: tocar derruba (e tocar de novo devolve). Correção sem teclado.
 *
 * O estado ligado é o de REPOUSO (`kept` nasce true na vision), então a grafia é invertida em
 * relação a um chip de filtro: quem foi derrubado é que fica apagado (`bg-muted` + `ink-mute`).
 */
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

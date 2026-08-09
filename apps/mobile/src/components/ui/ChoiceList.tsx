import { Pressable, View } from 'react-native';

import { cn } from '@/lib/cn';

import { Text } from './Text';

export interface ChoiceOption<T extends string> {
  id: T;
  label: string;
  hint?: string;
}

export interface ChoiceListProps<T extends string> {
  options: readonly ChoiceOption<T>[];
  onSelect: (id: T) => void;
  testIDPrefix: string;
  selected?: T | null;
}

function kebab(id: string): string {
  return id.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

export function ChoiceList<T extends string>({
  options,
  onSelect,
  testIDPrefix,
  selected = null,
}: ChoiceListProps<T>) {
  return (
    <View className="gap-3">
      {options.map((option) => {
        const isSelected = option.id === selected;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            testID={`${testIDPrefix}-${kebab(option.id)}`}
            onPress={() => onSelect(option.id)}
            className={cn(
              'rounded-card border px-4 py-4',
              isSelected ? 'border-primary bg-muted' : 'border-border bg-card'
            )}
            style={{ borderCurve: 'continuous' }}
          >
            <Text className="font-semibold text-foreground">{option.label}</Text>
            {option.hint ? <Text className="mt-1 text-sm text-ink-soft">{option.hint}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

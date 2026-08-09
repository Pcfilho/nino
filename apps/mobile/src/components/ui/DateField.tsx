import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';

import { cn } from '@/lib/cn';

import { FieldError } from './FieldError';
import { Text } from './Text';
import { FIELD_SURFACE, TextFieldInput } from './TextField';

export interface DateFieldProps {
  testID: string;
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  error?: string | null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toIso = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function handleNativeChange(onChange: (isoDate: string) => void) {
  return (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'set' && date) onChange(toIso(date));
  };
}

export function DateField({ testID, label, value, onChange, error }: DateFieldProps) {
  const { i18n } = useTranslation();
  const selected = useMemo(() => fromIso(value), [value]);
  const onNativeChange = useMemo(() => handleNativeChange(onChange), [onChange]);

  return (
    <View className="gap-1">
      {Platform.OS === 'ios' ? (
        <View className={cn(FIELD_SURFACE, 'py-2')}>
          <DateTimePicker
            testID={testID}
            accessibilityLabel={label}
            value={selected}
            mode="date"
            display="compact"
            onChange={onNativeChange}
          />
        </View>
      ) : Platform.OS === 'android' ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => DateTimePickerAndroid.open({ value: selected, mode: 'date', onChange: onNativeChange })}
          className={cn(FIELD_SURFACE, 'py-4')}
        >
          <Text className="text-foreground">{selected.toLocaleDateString(i18n.language)}</Text>
        </Pressable>
      ) : (
        <TextFieldInput
          testID={testID}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
        />
      )}
      <FieldError testID={`${testID}-error`} message={error} />
    </View>
  );
}

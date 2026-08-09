import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useMemo } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { cn } from '@/lib/cn';

import { FieldError } from './FieldError';
import { Text } from './Text';
import { FIELD_SURFACE, TextFieldInput } from './TextField';

export interface TimeFieldProps {
  testID: string;
  label: string;
  value: string;
  onChange: (hhmm: string) => void;
  error?: string | null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toHHMM = (date: Date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

function fromHHMM(hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(1970, 0, 1, Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
}

function handleNativeChange(onChange: (hhmm: string) => void) {
  return (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'set' && date) onChange(toHHMM(date));
  };
}

export function TimeField({ testID, label, value, onChange, error }: TimeFieldProps) {
  const selected = useMemo(() => fromHHMM(value), [value]);
  const onNativeChange = useMemo(() => handleNativeChange(onChange), [onChange]);

  return (
    <View className="gap-1">
      {Platform.OS === 'ios' ? (
        <View className={cn(FIELD_SURFACE, 'py-2')}>
          <DateTimePicker
            testID={testID}
            accessibilityLabel={label}
            value={selected}
            mode="time"
            display="compact"
            onChange={onNativeChange}
          />
        </View>
      ) : Platform.OS === 'android' ? (
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() =>
            DateTimePickerAndroid.open({
              value: selected,
              mode: 'time',
              is24Hour: true,
              onChange: onNativeChange,
            })
          }
          className={cn(FIELD_SURFACE, 'py-4')}
        >
          <Text className="text-foreground">{toHHMM(selected)}</Text>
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

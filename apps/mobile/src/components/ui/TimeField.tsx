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
  /** Horário do dia em HH:mm (mesmo formato aceito pelo regex de `diet.ts`). */
  value: string;
  onChange: (hhmm: string) => void;
  error?: string | null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toHHMM = (date: Date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

// O widget nativo de tempo é, por baixo, um `Date` — o dia em si não importa pro domínio (só usa
// hora:minuto, regex `^([01]\d|2[0-3]):[0-5]\d$` em `diet.ts`). Usar um dia FIXO (não `new
// Date()`, "hoje") em vez de um portador que muda com o relógio real: `new Date()` tornaria o
// componente não determinístico em teste (o dia mudaria a cada execução, exigindo mockar o
// relógio do sistema à toa) sem ganhar nada — nenhum código lê o dia de volta.
function fromHHMM(hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(1970, 0, 1, Number.isFinite(h) ? h : 0, Number.isFinite(m) ? m : 0, 0, 0);
}

// #404 (regra 2/3): horário de refeição é campo de TEMPO, não texto livre — mesma peça do
// `DateField` (nenhum componente novo), só com `mode="time"` e saída HH:mm em vez de
// yyyy-MM-dd. iOS usa `display="compact"` autônomo; Android dispara o diálogo imperativo via
// `DateTimePickerAndroid.open`. Ver `DateField.tsx` para o racional completo da divisão
// iOS/Android/web — é o mesmo aqui.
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
        // `py-2` e não o `py-4` do corpo de texto: o widget nativo já traz a própria altura.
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
        // Web: mesmo gap já documentado em `DateField` — a lib não tem widget próprio aqui.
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

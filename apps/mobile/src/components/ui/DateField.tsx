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
  /** Data pura em ISO (`yyyy-MM-dd`, mesmo formato de `z.iso.date()`). */
  value: string;
  onChange: (isoDate: string) => void;
  error?: string | null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const toIso = (date: Date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

// Constrói a partir dos componentes Y/M/D (não `new Date(iso)`): `new Date('2026-07-20')` é
// parseado como UTC meia-noite e escorrega pro dia anterior em fusos negativos (mesmo defeito
// já corrigido em `formatMeasuredAt`, #232). Aqui construímos a data já em hora LOCAL, então
// nenhuma conversão de fuso entra no caminho.
function fromIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

// #404 (regra 2, decisão do Paulo 2026-07-26): a primeira versão deste componente era um
// calendário desenhado à mão (grade de mês, prev/next, tap-pra-fechar) — rejeitada porque UI sem
// gate do dono do produto é a mesma invenção de direção visual que a issue proíbe, só que
// escondida atrás de "picker". `@react-native-community/datetimepicker` (instalado via
// `npx expo install`, autorizado por ele) substitui o miolo inteiro pelo widget real do SO —
// `UIDatePicker` no iOS, `DatePickerDialog` no Android. A API pública (`value`/`onChange` em
// ISO) não mudou: é a mesma desenhada desde a primeira versão.
//
// iOS e Android divergem na FORMA de mostrar o widget (não é escolha nossa, é como a lib
// funciona): `display="compact"` no iOS é auto-contido — o próprio componente é o botão E o
// popover nativo, sem estado de "aberto" nosso. No Android o componente não desenha nada quando
// montado direto; `DateTimePickerAndroid.open(...)` é a API imperativa que dispara o diálogo do
// sistema, e por isso o TRIGGER visível ali é nosso (mesma linha com borda dos outros campos).
//
// #404 (horário de medicação/dieta, decisão registrada no #563): a hora usa `TimeField`, um
// arquivo IRMÃO deste (mesma peça, mesmo racional de widget nativo), não um `mode` aqui. O
// contrato de saída deste componente é sempre ISO `yyyy-MM-dd` — um `mode` que trocasse o
// FORMATO de retorno conforme uma prop escondia duas coisas atrás de uma interface só.
function handleNativeChange(onChange: (isoDate: string) => void) {
  return (event: DateTimePickerEvent, date?: Date) => {
    // As duas plataformas emitem 'dismissed' quando o tutor fecha sem escolher (Android ao
    // cancelar o diálogo; iOS ao dispensar o popover do `compact` sem tocar num dia) — só 'set'
    // conta como escolha de verdade.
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
        // `py-2` e não o `py-4` do corpo de texto: o widget nativo já traz a própria altura.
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
        // Web: a biblioteca não tem widget próprio aqui (retorna `null`, ver
        // `datetimepicker.js`) — sem isso o campo simplesmente sumiria no build web do Expo
        // Router (CLAUDE.md: "Expo, mobile + web"). A regra 2 da issue mira as 6 telas do app
        // MOBILE; web não foi coberto nem pela issue nem pela decisão de instalar a lib, então
        // fica o texto livre que já existia antes — reportado ao Paulo, não decidido em silêncio.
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

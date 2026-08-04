import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/ui';

export interface FormFieldProps {
  label: string;
  /** Affordance na linha do rótulo (ex.: o "?" de referência de porte, #573). */
  action?: ReactNode;
  testID?: string;
  children: ReactNode;
}

/**
 * O rótulo de um campo que NÃO é `TextField`: seletor de data, lista de horários, fileira de
 * opções, interruptor.
 *
 * O `TextField` (§6) já traz o trio rótulo + campo + erro, e o `DateField`/`TimeField` trazem o
 * campo + erro — faltava a porta do rótulo pro resto, e sem ela cada tela remontava
 * `<View className="gap-2"><Text className="font-semibold">…` com uma grafia própria. O papel é o
 * MESMO do rótulo do `TextField` (`role="label"`, §4): dois campos vizinhos com rótulos de
 * tamanhos diferentes é o defeito que a §1 do doc mediu em cinco grafias.
 */
export function FormField({ label, action, testID, children }: FormFieldProps) {
  return (
    <View className="gap-2" testID={testID}>
      {action ? (
        <View className="flex-row items-center gap-2">
          <Text role="label">{label}</Text>
          {action}
        </View>
      ) : (
        <Text role="label">{label}</Text>
      )}
      {children}
    </View>
  );
}

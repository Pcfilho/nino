import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/constants/tokens';

import { Text } from './Text';

export interface LoadingProps {
  testID: string;
  /** Copy já resolvida pelo chamador. Primitivo não chama `t()`. */
  label?: string;
  /** @default 'small' */
  size?: 'small' | 'large';
}

/**
 * Estado de carga (`padroes-de-tela.md` §7 e §8.3) — a porta para os 20 `ActivityIndicator`
 * crus espalhados pelas telas.
 *
 * A cor é `primary` e não o default do sistema: metade das chamadas atuais já passa
 * `color={colors.primary}` e a outra metade não, então a mesma espera muda de cor conforme a
 * tela. Fixar aqui é o que torna o critério de aceite "zero `ActivityIndicator` cru fora de
 * `components/ui/`" uma migração sem perda.
 *
 * O `testID` fica no CONTÊINER (e o indicador ganha `-indicator`) para que trocar
 * `<ActivityIndicator testID="x" />` por `<Loading testID="x" />` mantenha o
 * `getByTestId('x')` das telas funcionando.
 */
export function Loading({ testID, label, size = 'small' }: LoadingProps) {
  return (
    <View testID={testID} className="items-center justify-center gap-2">
      <ActivityIndicator testID={`${testID}-indicator`} size={size} color={colors.primary} />
      {label ? (
        <Text testID={`${testID}-label`} className="text-sm text-ink-soft">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

import { Pressable, View } from 'react-native';

import { Text } from './Text';

export interface SectionHeaderProps {
  title: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
}

/**
 * Cabeçalho de seção (`docs/design/padroes-de-tela.md` §4) — a porta para a grafia que o §1 mediu em
 * CINCO versões diferentes de "isto é um título".
 *
 * As classes são as dos papéis `heading` (título) e `label` (ação) da tabela do §4. Elas estão
 * escritas à mão aqui só enquanto o `role` do `Text` não existe; quando existir, o corpo deste
 * componente vira `<Text role="heading">` sem mudar um pixel.
 *
 * A ação NÃO é laranja, e isso é a nota N1 do §5 aplicada: um "ver todos" em `text-primary` vira um
 * segundo CTA competindo com o botão principal da tela.
 */
export function SectionHeader({ title, action, testID }: SectionHeaderProps) {
  return (
    <View className="flex-row items-center justify-between gap-2" testID={testID}>
      <Text className="flex-1 text-xl font-semibold">{title}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          // A ação herda o testID do cabeçalho porque a API do §4 não lhe dá um próprio: quem
          // precisa tocá-la em teste/e2e passa `testID` no `SectionHeader`.
          testID={testID ? `${testID}-action` : undefined}
          onPress={action.onPress}
          hitSlop={8}
        >
          <Text className="text-sm font-medium">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

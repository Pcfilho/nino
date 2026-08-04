import { Pressable, View } from 'react-native';

import { SFSymbol, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

interface CaptureHeaderProps {
  showExit: boolean;
  showTitle: boolean;
  onExit: () => void;
  exitLabel: string;
  title: string;
}

/**
 * Cabeçalho compartilhado pelos DOIS retornos de tela cheia da captura (normal e degradado,
 * #371) — duplicar o JSX nos dois lugares foi como a #569 sobreviveu escondida no segundo.
 *
 * #569 (decisão do Paulo, 26/07/2026): "Agora não" na ESQUERDA, título CENTRALIZADO, MESMA linha
 * — não duas colunas empilhadas com espaçamento entre elas. `flex-1 text-center` no título só
 * entra quando a saída está visível: ele reparte o que sobra da linha DEPOIS do botão de saída e
 * centraliza dentro disso, não contra a largura inteira da tela (um espelho invisível do lado
 * direito, do tamanho exato da saída, resolveria isso — mas exigiria inventar uma largura que
 * ninguém mediu). Chamado pro gate de device: com "Agora não" (mais largo que um ícone solo) o
 * título fica perceptivelmente à direita do centro geométrico.
 *
 * A saída NÃO vira `Button`: ela é afordância de chrome (ícone + rótulo pequeno, encostada na
 * margem por `-ml-2`), não pílula de ação. `hierarquia-de-botoes.md` só reivindica as pílulas.
 */
export function CaptureHeader({
  showExit,
  showTitle,
  onExit,
  exitLabel,
  title,
}: CaptureHeaderProps) {
  if (!showExit && !showTitle) return null;
  return (
    <View className="flex-row items-center" testID="capture-header">
      {showExit ? (
        <Pressable
          testID="capture-exit"
          accessibilityRole="button"
          accessibilityLabel={exitLabel}
          onPress={onExit}
          className="-ml-2 flex-row items-center gap-2 rounded-full px-2 py-1"
        >
          <SFSymbol name="xmark" color={colors['muted-foreground']} />
          <Text className="text-sm font-semibold text-muted-foreground">{exitLabel}</Text>
        </Pressable>
      ) : null}
      {showTitle ? (
        <Text testID="capture-title" role="title" className={cn(showExit && 'flex-1 text-center')}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

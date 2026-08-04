import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

// Alvo de toque mínimo do HIG. Em `min-h-[44px]` e não `min-h-11` de propósito: a escala de
// espaçamento do NativeWind é em `rem`, e o valor do `rem` em RN não é 16 — `min-h-11` renderiza
// 38,5pt e o alvo nasceria abaixo do piso sem nada acusar.
const MIN_TOUCH_TARGET = 'min-h-[44px]';

export interface ListItemProps {
  testID: string;
  title: string;
  subtitle?: string;
  /** SF Symbol à esquerda — iOS-only (`SFSymbol` cai em `null` em Android/web). */
  icon?: SFSymbolName;
  /** Slot à direita do texto, tipicamente um `<StatusChip>`. */
  status?: ReactNode;
  onPress?: () => void;
  /** @default true quando há `onPress`, false quando não há. */
  chevron?: boolean;
  /**
   * Linha que remove/apaga. Tinge o rótulo e o ícone de `destructive`.
   * @see o comentário sobre contraste, abaixo — `destructive` como TEXTO é dívida de paleta.
   */
  destructive?: boolean;
}

/**
 * Linha de lista (carteira, medicações, histórico) — `padroes-de-tela.md` §7.
 *
 * A LINHA INTEIRA é o alvo, nunca um botão dentro dela: `hierarquia-de-botoes.md` §3 classifica
 * "linha de lista com chevron" como o que NÃO é botão, e o §2 da spec-12 diz a mesma coisa pelo
 * outro lado ("o card É o botão, sem pill outline interna"). Sem `onPress` a linha vira `View`
 * pura — sem `accessibilityRole`, sem chevron, sem nada que prometa toque a quem lê a tela.
 */
export function ListItem({
  testID,
  title,
  subtitle,
  icon,
  status,
  onPress,
  chevron,
  destructive = false,
}: ListItemProps) {
  const pressable = Boolean(onPress);
  const showChevron = chevron ?? pressable;

  const content = (
    <>
      {icon ? (
        <SFSymbol
          name={icon}
          size={20}
          color={destructive ? colors.destructive : colors['ink-soft']}
        />
      ) : null}
      <View className="flex-1">
        {/* `destructive` no RÓTULO é a dívida de paleta que `padroes-de-tela.md` §7 já declarou
            para o `overdue` do StatusChip: `destructive` (#D9695A) mede 3,4:1 sobre `card` e
            3,2:1 sobre `background`, abaixo do AA de 4,5:1 para texto normal. Aqui, ao contrário
            do chip, NÃO existe alternativa que ainda comunique "esta linha apaga" — e o repo já
            tem 20 usos de `text-destructive` como texto de erro, então esconder o vermelho só
            neste componente criaria uma terceira convenção. O conserto real é um token
            `destructive-ink` escuro, que é decisão de paleta e não se toma numa PR de composição.
            Fica declarado, não escondido. */}
        <Text
          numberOfLines={1}
          className={cn('font-semibold', destructive ? 'text-destructive' : 'text-foreground')}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text testID={`${testID}-subtitle`} numberOfLines={2} className="mt-1 text-xs text-ink-soft">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {status}
      {showChevron ? (
        // O `View` existe para o chevron ser assertável fora do iOS: `SFSymbol` renderiza
        // `fallback` (null) em Android/web, então um testID posto no símbolo desaparece junto
        // com ele — e o teste passaria a medir a plataforma, não o componente.
        <View testID={`${testID}-chevron`}>
          <SFSymbol name="chevron.right" size={15} color={colors['ink-mute']} />
        </View>
      ) : null}
    </>
  );

  const className = cn(MIN_TOUCH_TARGET, 'flex-row items-center gap-2 px-4 py-3');

  if (!pressable) {
    return (
      <View testID={testID} className={className}>
        {content}
      </View>
    );
  }

  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} className={className}>
      {content}
    </Pressable>
  );
}

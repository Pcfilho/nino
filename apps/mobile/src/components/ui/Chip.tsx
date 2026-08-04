import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

// A pílula colhida mede ~36pt de altura, abaixo dos 44pt do HIG. Aumentar o padding mudaria o
// desenho já aprovado (rating do reveal, traços do onboarding), então o alvo cresce por
// `hitSlop`, que não muda um pixel.
const TOUCH_TARGET_SLOP = 4;

export interface ChipProps {
  testID: string;
  label: string;
  selected?: boolean;
  /** Ausente = chip estático (etiqueta). Presente = chip de seleção, com papel de botão. */
  onPress?: () => void;
  /** SF Symbol antes do rótulo — iOS-only. */
  icon?: SFSymbolName;
}

/**
 * Chip de seleção — o destino do que NÃO é botão (`hierarquia-de-botoes.md` §3).
 *
 * O selecionado usa `accent`/borda e **nunca `primary`, nem sólido nem tint** (critério de
 * aceite 7 daquele doc): um chip laranja disputa a atenção com o único CTA da tela, e foi
 * exatamente por não existir este componente que "um CTA laranja por tela" deixou de ser
 * contável — nada no código distinguia um CTA de um chip marcado, os dois eram `bg-primary`
 * num `Pressable` arredondado.
 */
export function Chip({ testID, label, selected = false, onPress, icon }: ChipProps) {
  // `border-border` (hairline decorativo) e não `border-ink-mute` (perímetro de controle, #470):
  // é a grafia das duas implementações já aprovadas no gate (CartoonReasonStep, SignUpInvite), e
  // trocá-la aqui mudaria o desenho de chip em todo o app por decisão de componente. Divergência
  // declarada, não resolvida: o piso de 3:1 do WCAG 1.4.11 para limite de componente é a mesma
  // medida que moveu o `Button`, e vale a mesma conversa — em issue de paleta, não aqui.
  const className = cn(
    'flex-row items-center gap-2 self-start rounded-full border px-4 py-2',
    selected ? 'border-accent bg-accent' : 'border-border bg-muted',
  );
  const labelClassName = cn('text-sm', selected ? 'text-accent-foreground' : 'text-foreground');
  const iconColor = selected ? colors['accent-foreground'] : colors.foreground;

  const content = (
    <>
      {icon ? <SFSymbol name={icon} size={16} color={iconColor} /> : null}
      <Text className={labelClassName}>{label}</Text>
    </>
  );

  if (!onPress) {
    return (
      <View testID={testID} className={className}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={TOUCH_TARGET_SLOP}
      onPress={onPress}
      className={className}
    >
      {content}
    </Pressable>
  );
}

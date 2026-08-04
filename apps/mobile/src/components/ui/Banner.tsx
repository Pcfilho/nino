import { Pressable, View } from 'react-native';

import { colors } from '@/constants/tokens';
import { cn } from '@/lib/cn';

import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

export type BannerTone = 'info' | 'attention' | 'error' | 'success';

interface Tone {
  container: string;
  text: string;
  icon: SFSymbolName;
  iconColor: string;
}

// Zero token de cor novo. Toda variante carrega `border` (largura 1) mesmo quando a borda tem a
// cor do próprio fundo (`attention`): sem isso o banner mudaria de altura ao trocar de tom.
//
// `error` é a linha que precisa de justificativa, e é a mesma da §7 de `padroes-de-tela.md`:
// vermelho como SINAL, nunca como TEXTO. `destructive` (#D9695A) mede 3,4:1 sobre `card` e
// reprovaria o AA de 4,5:1 para texto normal, então ele entra pela BORDA e pelo ÍCONE — a borda
// mede 3,2:1 contra o papel adjacente, acima do piso de 3:1 do WCAG 1.4.11 — e a mensagem fica
// `foreground` sobre `muted` (9,6:1). A borda importa: `SFSymbol` é iOS-only, então num Android
// o ícone some e o vermelho precisa sobreviver em algum lugar.
//
// `info` herda a superfície exata do `DrPetErrorBanner` que este componente generaliza —
// `bg-secondary` + `border-ink-mute`, hairline escolhido no #470 porque `border-border` mede
// 1,23:1 sobre o papel, abaixo do mesmo piso de 3:1.
const TONES: Record<BannerTone, Tone> = {
  info: {
    container: 'border-ink-mute bg-secondary',
    text: 'text-foreground',
    icon: 'info.circle.fill',
    iconColor: colors['ink-soft'],
  },
  attention: {
    container: 'border-accent bg-accent',
    text: 'text-accent-foreground',
    icon: 'exclamationmark.triangle.fill',
    iconColor: colors['accent-foreground'],
  },
  error: {
    container: 'border-destructive bg-muted',
    text: 'text-foreground',
    icon: 'exclamationmark.circle.fill',
    iconColor: colors.destructive,
  },
  success: {
    container: 'border-mint bg-mint-soft',
    text: 'text-sage-ink',
    icon: 'checkmark.circle.fill',
    iconColor: colors['sage-ink'],
  },
};

export interface BannerProps {
  tone: BannerTone;
  /** Copy já resolvida pelo chamador. Primitivo não chama `t()`. */
  message: string;
  title?: string;
  action?: { label: string; onPress: () => void };
  testID: string;
}

/**
 * Aviso inline (`padroes-de-tela.md` §7 e §8.3: erro é `Banner`, nunca `<Text>` solto).
 * Generaliza o `DrPetErrorBanner` e os avisos inline soltos.
 *
 * ADR 0007 regra 2 vale aqui igual ao `StatusChip`: o banner pode ser tão saliente quanto a
 * gravidade pedir, e a saliência mora nele — nunca no mascote. Regra 1 é do chamador, que
 * escreve a `message`: fato dirigido ao pet, jamais julgamento do tutor.
 */
export function Banner({ tone, message, title, action, testID }: BannerProps) {
  const { container, text, icon, iconColor } = TONES[tone];

  return (
    <View
      testID={testID}
      className={cn('gap-2 rounded-card border p-4', container)}
      style={{ borderCurve: 'continuous' }}
    >
      <View className="flex-row items-start gap-2">
        <SFSymbol name={icon} size={19} color={iconColor} />
        <View className="flex-1 gap-2">
          {title ? (
            <Text testID={`${testID}-title`} className={cn('font-semibold', text)}>
              {title}
            </Text>
          ) : null}
          <Text testID={`${testID}-message`} className={cn('text-sm', text)}>
            {message}
          </Text>
        </View>
      </View>
      {action ? (
        // Ação terciária em texto, não pílula: um `Button` dentro do aviso viraria um segundo CTA
        // competindo com o da tela (`hierarquia-de-botoes.md` §1). `hitSlop` leva o alvo aos 44pt
        // sem engordar o banner.
        <Pressable
          testID={`${testID}-action`}
          accessibilityRole="button"
          hitSlop={12}
          onPress={action.onPress}
          className="self-start"
        >
          <Text className={cn('text-sm font-semibold', text)}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

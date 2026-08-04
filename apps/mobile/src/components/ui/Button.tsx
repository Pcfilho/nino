import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors } from '@/constants/tokens';

import {
  buttonContainer,
  buttonIconColor,
  buttonLabel,
  type ButtonSize,
  type ButtonVariant,
} from './button-classes';
import { SFSymbol, type SFSymbolName } from './SFSymbol';
import { Text } from './Text';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  title: string;
  variant?: ButtonVariant;
  /** `lg` (56pt, largura cheia) é o gesto único de uma tela dedicada — ver `bySize`. */
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  /** SF Symbol aditivo antes do label — iOS-only, sem efeito visual em Android/web. */
  icon?: SFSymbolName;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  onPressIn,
  onPressOut,
  ...rest
}: ButtonProps) {
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={animatedStyle}
      onPressIn={(e) => {
        scale.value = withTiming(0.97, { duration: 90 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withTiming(1, { duration: 120 });
        onPressOut?.(e);
      }}
      className={buttonContainer(variant, isDisabled, size)}
      {...rest}
    >
      {/* Primeiro filho = camada de trás. `style` e não `className`: LinearGradient é componente
          nativo de terceiro sem `cssInterop` registrado neste repo, onde `className` é no-op
          silencioso (mesmo gotcha do ChatBubble.tsx). O preenchimento é `inset: 0` e não o atalho
          do RN porque a cerca `check-stylesheet-usage.js` conta esse atalho por arquivo. */}
      {variant === 'primary-gradient' ? (
        <LinearGradient
          testID="button-gradient"
          colors={[colors['primary-gradient-start'], colors.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ position: 'absolute', inset: 0 }}
        />
      ) : null}
      {loading ? (
        <ActivityIndicator />
      ) : (
        <View className="flex-row items-center gap-2">
          {icon ? <SFSymbol name={icon} size={18} color={buttonIconColor[variant]} /> : null}
          <Text className={`text-base font-semibold ${buttonLabel[variant]}`}>{title}</Text>
        </View>
      )}
    </AnimatedPressable>
  );
}

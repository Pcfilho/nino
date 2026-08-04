import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, View, type ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassStyle,
} from 'expo-glass-effect';

import { colors, radius } from '@/constants/tokens';

export type FloatingSurfaceMode = 'glass' | 'blur' | 'solid';

const DEFAULT_RADIUS = parseInt(radius.card, 10);
const DEFAULT_TINT = colors.card;
const BLUR_INTENSITY = 40;

// Árvore de fallback do Liquid Glass (nota design-liquid-glass-nino-g, Maestro):
// 1. isGlassEffectAPIAvailable() === false → nunca monta GlassView (crasha em betas do iOS 26,
//    expo/expo#40911) → cai pro fallback.
// 2. isLiquidGlassAvailable() === false (iOS<26 ou Android) → cai pro fallback.
// 3. fallback: iOS → BlurView (expo-blur); Android → sólido nos tokens (nunca simular glass).
// 4. só quando 1 e 2 passam: AccessibilityInfo.isReduceTransparencyEnabled() === true → sólido
//    mesmo com glass disponível (valor pode mudar em runtime, daí o listener).
function useFloatingSurfaceMode(): FloatingSurfaceMode {
  const glassCapable = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (!glassCapable) return;
    let mounted = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => {
      if (mounted) setReduceTransparency(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      setReduceTransparency,
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [glassCapable]);

  if (!glassCapable) return Platform.OS === 'ios' ? 'blur' : 'solid';
  return reduceTransparency ? 'solid' : 'glass';
}

export interface FloatingSurfaceProps extends Omit<ViewProps, 'style' | 'children'> {
  children?: ViewProps['children'];
  /** Cor da superfície — única via de cor deste componente (nunca `bg-*`/`opacity-*`). */
  tintColor?: string;
  glassStyle?: GlassStyle;
  isInteractive?: boolean;
  /** Raio dos cantos em px, aplicado junto com `borderCurve: 'continuous'`. @default tokens.radius.card */
  radius?: number;
  style?: ViewProps['style'];
}

// Painel flutuante com Liquid Glass e fallback blur/sólido — ver nota design-liquid-glass-nino-g.
// Estiliza só via `style`/`tintColor` (não NativeWind `className`): GlassView e BlurView são
// componentes nativos de terceiros sem `cssInterop` registrado neste repo, então `className`
// seria um no-op silencioso neles. borderRadius + borderCurve sempre juntos no mesmo objeto de
// style — misturar com `rounded-*` do Tailwind dessincronizaria o valor do GlassView nativo.
// `isInteractive` só é lido na montagem do GlassView nativo; a `key` abaixo força remontagem se
// mudar em runtime.
export function FloatingSurface({
  children,
  tintColor = DEFAULT_TINT,
  glassStyle = 'regular',
  isInteractive = false,
  radius: cornerRadius = DEFAULT_RADIUS,
  style,
  testID,
  ...rest
}: FloatingSurfaceProps) {
  const mode = useFloatingSurfaceMode();
  const cornerStyle = { borderRadius: cornerRadius, borderCurve: 'continuous' as const };

  if (mode === 'glass') {
    return (
      <GlassView
        key={`glass-${isInteractive}`}
        testID={testID}
        glassEffectStyle={glassStyle}
        tintColor={tintColor}
        isInteractive={isInteractive}
        style={[cornerStyle, style]}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }

  if (mode === 'blur') {
    return (
      <BlurView
        testID={testID}
        intensity={BLUR_INTENSITY}
        tint="light"
        style={[cornerStyle, { overflow: 'hidden', backgroundColor: `${tintColor}CC` }, style]}
        {...rest}
      >
        {children}
      </BlurView>
    );
  }

  return (
    <View testID={testID} style={[cornerStyle, { backgroundColor: tintColor }, style]} {...rest}>
      {children}
    </View>
  );
}

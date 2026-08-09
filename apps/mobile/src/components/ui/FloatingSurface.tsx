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
  tintColor?: string;
  glassStyle?: GlassStyle;
  isInteractive?: boolean;
  radius?: number;
  style?: ViewProps['style'];
}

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

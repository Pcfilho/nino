import { LinearGradient } from 'expo-linear-gradient';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';

import { colors } from '@/constants/tokens';
import { hexToRgb, type RgbColor } from '@/lib/contrast';


export const SKY_COLORS = [colors.background, colors.background, colors['paper-warm']] as const;
export const SKY_LOCATIONS = [0, 0.52, 1] as const;
export const SKY_START = { x: 0.25, y: 0 } as const;
export const SKY_END = { x: 0.9, y: 1 } as const;

export const GROUND_HEIGHT_RATIO = 0.44;

export const GROUND_PATH =
  'M 0 100 L 0 38 C 16 34, 30 26, 48 22 C 66 18, 84 13, 100 10 L 100 100 Z';

export interface GroundStop {
  readonly offset: number;
  readonly color: string;
  readonly opacity: number;
}

export const GROUND_STOPS: readonly GroundStop[] = [
  { offset: 0, color: colors['peach-highlight'], opacity: 0.16 },
  { offset: 0.4, color: colors['peach-glow-start'], opacity: 0.3 },
  { offset: 1, color: colors['peach-highlight'], opacity: 0.06 },
];

export const MICROCOPY_GROUND_BAND = 0.81;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function groundStopAt(fraction: number): { color: RgbColor; opacity: number } {
  const clamped = Math.min(1, Math.max(0, fraction));
  const upperIndex = GROUND_STOPS.findIndex((stop) => stop.offset >= clamped);
  const upper = GROUND_STOPS[upperIndex === -1 ? GROUND_STOPS.length - 1 : upperIndex];
  const lower = GROUND_STOPS[Math.max(0, (upperIndex === -1 ? GROUND_STOPS.length : upperIndex) - 1)];
  const span = upper.offset - lower.offset;
  const t = span === 0 ? 0 : (clamped - lower.offset) / span;
  const [lr, lg, lb] = hexToRgb(lower.color);
  const [ur, ug, ub] = hexToRgb(upper.color);

  return {
    color: [lerp(lr, ur, t), lerp(lg, ug, t), lerp(lb, ub, t)] as const,
    opacity: lerp(lower.opacity, upper.opacity, t),
  };
}

export function WelcomeStage() {
  const { width, height } = useWindowDimensions();
  const groundHeight = Math.round(height * GROUND_HEIGHT_RATIO);

  return (
    <View
      testID="welcome-stage"
      pointerEvents="none"
      style={{ position: 'absolute', inset: 0 }}
    >
      <LinearGradient
        testID="welcome-sky"
        colors={SKY_COLORS as unknown as [string, string, string]}
        locations={SKY_LOCATIONS as unknown as [number, number, number]}
        start={SKY_START}
        end={SKY_END}
        style={{ position: 'absolute', inset: 0 }}
      />
      <Svg
        testID="welcome-ground"
        width={width}
        height={groundHeight}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ position: 'absolute', left: 0, bottom: 0 }}
      >
        <Defs>
          <SvgLinearGradient id="welcome-ground-fill" x1="0" y1="0" x2="0" y2="1">
            {GROUND_STOPS.map((stop) => (
              <Stop
                key={stop.offset}
                offset={`${stop.offset * 100}%`}
                stopColor={stop.color}
                stopOpacity={stop.opacity}
              />
            ))}
          </SvgLinearGradient>
        </Defs>
        <Path d={GROUND_PATH} fill="url(#welcome-ground-fill)" />
      </Svg>
    </View>
  );
}

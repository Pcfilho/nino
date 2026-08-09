import { Text as RNText, type TextProps } from 'react-native';
import { cn } from '@/lib/cn';

function resolveFontFamily(className: string): string {
  if (/\bfont-(extrabold|bold)\b/.test(className)) return 'Quicksand_700Bold';
  if (/\bfont-semibold\b/.test(className)) return 'Quicksand_600SemiBold';
  if (/\bfont-medium\b/.test(className)) return 'NunitoSans_600SemiBold';
  return 'NunitoSans_400Regular';
}

export type TextRole = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

const ROLE_CLASSES: Record<TextRole, string> = {
  display: 'text-3xl font-bold',
  title: 'text-2xl font-bold',
  heading: 'text-xl font-semibold',
  body: 'text-base',
  label: 'text-sm font-medium',
  caption: 'text-xs text-ink-soft',
};

export type NinoTextProps = Omit<TextProps, 'role'> & {
  className?: string;
  role?: TextRole;
};

export function Text({ className, style, role, ...rest }: NinoTextProps) {
  const merged = cn('text-foreground', role && ROLE_CLASSES[role], className);
  return <RNText className={merged} style={[{ fontFamily: resolveFontFamily(merged) }, style]} {...rest} />;
}

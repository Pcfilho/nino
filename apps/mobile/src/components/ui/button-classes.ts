import { cn } from '@/lib/cn';
import { colors } from '@/constants/tokens';

export type ButtonVariant = 'primary' | 'primary-gradient' | 'confirm' | 'secondary' | 'ghost';

export type ButtonSize = 'md' | 'lg';

const byVariant: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  'primary-gradient': 'bg-primary overflow-hidden',
  confirm: 'bg-confirm',
  secondary: 'bg-secondary border border-ink-mute',
  ghost: 'bg-transparent',
};

const bySize: Record<ButtonSize, string> = {
  md: 'h-12 px-5',
  lg: 'h-14 w-full px-6',
};

export function buttonContainer(
  variant: ButtonVariant,
  disabled: boolean,
  size: ButtonSize = 'md'
): string {
  return cn(
    'flex-row items-center justify-center rounded-pill',
    bySize[size],
    byVariant[variant],
    disabled && 'opacity-50'
  );
}

export const buttonLabel: Record<ButtonVariant, string> = {
  primary: 'text-primary-foreground',
  'primary-gradient': 'text-primary-foreground',
  confirm: 'text-foreground',
  secondary: 'text-foreground',
  ghost: 'text-foreground',
};

export const buttonIconColor: Record<ButtonVariant, string> = {
  primary: colors['primary-foreground'],
  'primary-gradient': colors['primary-foreground'],
  confirm: colors.foreground,
  secondary: colors.foreground,
  ghost: colors.foreground,
};

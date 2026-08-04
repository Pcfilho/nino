import { View, type ViewProps } from 'react-native';
import { cn } from '@/lib/cn';

// borderCurve não tem equivalente NativeWind/className — precisa ir via `style` (mesmo padrão
// do FloatingSurface): borderRadius (Tailwind `rounded-card`) e borderCurve nunca dessincronizam
// porque o valor do raio continua vindo só do token, aqui só ligamos o "squircle" nativo do iOS.
export function Card({ className, style, ...rest }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn('rounded-card border border-border bg-card p-4', className)}
      style={[{ borderCurve: 'continuous' }, style]}
      {...rest}
    />
  );
}

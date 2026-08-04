import { SymbolView, type SFSymbol as SFSymbolName } from 'expo-symbols';
import type { ReactNode } from 'react';
import type { ColorValue } from 'react-native';

export type { SFSymbolName };

export interface SFSymbolProps {
  name: SFSymbolName;
  size?: number;
  color?: ColorValue;
  testID?: string;
  /** Renderizado no lugar do símbolo em Android/web. @default null (ícone puramente decorativo). */
  fallback?: ReactNode;
}

// SF Symbol é iOS-only (expo-symbols): passar `name` como string simples (não o objeto
// {ios,android,web}) faz o SymbolView cair no `fallback` em Android/web sem quebrar layout — o
// label de texto ao lado continua sendo a affordance principal nessas plataformas. Use
// `fallback` quando o símbolo carrega o único sinal de estado (ex.: check de um checkbox).
export function SFSymbol({ name, size = 20, color, testID, fallback = null }: SFSymbolProps) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight="medium"
      testID={testID}
      fallback={fallback}
    />
  );
}

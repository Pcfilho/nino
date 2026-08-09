import { SymbolView, type SFSymbol as SFSymbolName } from 'expo-symbols';
import type { ReactNode } from 'react';
import type { ColorValue } from 'react-native';

export type { SFSymbolName };

export interface SFSymbolProps {
  name: SFSymbolName;
  size?: number;
  color?: ColorValue;
  testID?: string;
  fallback?: ReactNode;
}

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

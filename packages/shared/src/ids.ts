import { uuidv7 } from 'uuidv7';

/**
 * ID canônico do Nino: uuidv7 (time-ordered, mintável no client → mantém identidade
 * no sync offline e em mutações otimistas). Mesmo `genId` no Nest e no mobile.
 * No React Native exige polyfill `react-native-get-random-values` no entry.
 */
export function genId(): string {
  return uuidv7();
}

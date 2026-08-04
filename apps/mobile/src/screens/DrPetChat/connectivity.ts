import { ApiRequestError } from '@/lib/api';

/**
 * Falha de REDE, não de servidor (spec-07 §7).
 *
 * Este app não tem `@react-native-community/netinfo` nem `expo-network`, e dependência nova é
 * `npx expo install` + build nativo (CLAUDE.md regra 10) — não cabe numa PR de tela. O sinal
 * honesto que sobra é o que já acontece: `fetch` do React Native rejeita com `TypeError`
 * ("Network request failed") quando o device não alcança a rede, enquanto qualquer resposta do
 * servidor (inclusive 5xx) chega como `ApiRequestError`. Ou seja: a tela diz "sem conexão"
 * quando ELA TENTOU e não saiu do device, nunca por adivinhação.
 *
 * A consequência aceita: sem rádio para escutar, o estado offline só nasce depois de uma
 * tentativa, e some quando a próxima dá certo.
 */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof ApiRequestError) return false;
  return error instanceof TypeError;
}

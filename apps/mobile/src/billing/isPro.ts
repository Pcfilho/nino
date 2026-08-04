import type { CustomerInfo } from 'react-native-purchases';

/** Entitlement padrão que destrava os recursos Pro. */
export const DEFAULT_ENTITLEMENT = 'pro';

/**
 * Decide se o usuário é Pro a partir do `CustomerInfo` do RevenueCat.
 *
 * Função pura (sem efeitos colaterais) para facilitar testes e reuso. Retorna `true`
 * apenas quando há um entitlement ativo com a chave informada. Tolerante a `null`/`undefined`
 * e a formatos parciais — nunca lança.
 */
export function computeIsPro(
  customerInfo: CustomerInfo | null | undefined,
  entitlement: string = DEFAULT_ENTITLEMENT,
): boolean {
  return Boolean(customerInfo?.entitlements?.active?.[entitlement]);
}

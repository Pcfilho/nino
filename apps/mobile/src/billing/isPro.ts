import type { CustomerInfo } from 'react-native-purchases';

export const DEFAULT_ENTITLEMENT = 'pro';

export function computeIsPro(
  customerInfo: CustomerInfo | null | undefined,
  entitlement: string = DEFAULT_ENTITLEMENT,
): boolean {
  return Boolean(customerInfo?.entitlements?.active?.[entitlement]);
}

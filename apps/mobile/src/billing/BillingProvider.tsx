import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesOfferings } from 'react-native-purchases';

import { computeIsPro, DEFAULT_ENTITLEMENT } from './isPro';

interface BillingContextValue {
  isPro: boolean;
  loading: boolean;
  offerings: PurchasesOfferings | null;
  customerInfo: CustomerInfo | null;
  purchasePackage: (packageId: string) => Promise<boolean>;
  restorePurchases: () => Promise<void>;
  refresh: () => Promise<void>;
}

const BillingContext = createContext<BillingContextValue | null>(null);

function getApiKey(): string | undefined {
  const key = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_IOS : process.env.EXPO_PUBLIC_RC_ANDROID;
  return key && key.length > 0 ? key : undefined;
}

export function BillingProvider({ children }: { children: ReactNode }) {
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);
  const [loading, setLoading] = useState(() => getApiKey() != null);
  const configuredRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!configuredRef.current) return;
    const [info, offers] = await Promise.all([Purchases.getCustomerInfo(), Purchases.getOfferings()]);
    setCustomerInfo(info);
    setOfferings(offers);
  }, []);

  useEffect(() => {
    const apiKey = getApiKey();
    if (!apiKey) return;

    let active = true;
    const onUpdate = (info: CustomerInfo) => {
      if (active) setCustomerInfo(info);
    };

    Purchases.configure({ apiKey });
    configuredRef.current = true;
    Purchases.addCustomerInfoUpdateListener(onUpdate);

    refresh()
      .catch(() => {
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      Purchases.removeCustomerInfoUpdateListener(onUpdate);
    };
  }, [refresh]);

  const purchasePackage = useCallback(
    async (packageId: string): Promise<boolean> => {
      if (!configuredRef.current) return false;
      const pkg = offerings?.current?.availablePackages.find((p) => p.identifier === packageId);
      if (!pkg) return false;
      try {
        const { customerInfo: info } = await Purchases.purchasePackage(pkg);
        setCustomerInfo(info);
        return true;
      } catch (error) {
        if ((error as { userCancelled?: boolean }).userCancelled) return false;
        throw error;
      }
    },
    [offerings],
  );

  const restorePurchases = useCallback(async () => {
    if (!configuredRef.current) return;
    const info = await Purchases.restorePurchases();
    setCustomerInfo(info);
  }, []);

  const isPro = useMemo(() => computeIsPro(customerInfo, DEFAULT_ENTITLEMENT), [customerInfo]);

  const value = useMemo<BillingContextValue>(
    () => ({ isPro, loading, offerings, customerInfo, purchasePackage, restorePurchases, refresh }),
    [isPro, loading, offerings, customerInfo, purchasePackage, restorePurchases, refresh],
  );

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling(): BillingContextValue {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling deve ser usado dentro de <BillingProvider>');
  return ctx;
}

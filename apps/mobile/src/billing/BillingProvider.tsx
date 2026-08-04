import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesOfferings } from 'react-native-purchases';

import { computeIsPro, DEFAULT_ENTITLEMENT } from './isPro';

interface BillingContextValue {
  /** `true` quando o usuário tem o entitlement Pro ativo. */
  isPro: boolean;
  /** `true` enquanto a primeira sincronização com o RevenueCat não termina. */
  loading: boolean;
  /** Ofertas configuradas no RevenueCat (ou `null` se ainda não carregadas / sem chave). */
  offerings: PurchasesOfferings | null;
  /** Estado atual do cliente (entitlements, assinaturas). `null` se sem chave. */
  customerInfo: CustomerInfo | null;
  /** Compra um pacote pelo `identifier` (de `offerings.current.availablePackages`). Retorna `false` se o usuário cancelar. */
  purchasePackage: (packageId: string) => Promise<boolean>;
  /** Restaura compras anteriores (troca de aparelho, reinstalação). */
  restorePurchases: () => Promise<void>;
  /** Recarrega `customerInfo` + `offerings` do RevenueCat. */
  refresh: () => Promise<void>;
}

const BillingContext = createContext<BillingContextValue | null>(null);

/** Lê a chave do RevenueCat por plataforma. Retorna `undefined` se não houver chave configurada. */
function getApiKey(): string | undefined {
  const key = Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_RC_IOS : process.env.EXPO_PUBLIC_RC_ANDROID;
  return key && key.length > 0 ? key : undefined;
}

/**
 * Provedor de billing (RevenueCat). Standalone: configura o SDK sem amarrar a um usuário
 * (anonymous app user id). Se não houver chave de API, vira no-op: `isPro` fica `false`,
 * nada quebra e nenhuma chamada de rede é feita.
 */
export function BillingProvider({ children }: { children: ReactNode }) {
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);
  // Sem chave = modo no-op: já começa `false` (evita setState síncrono no effect).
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
    if (!apiKey) return; // Sem chave: modo no-op; `loading` já nasce `false`.

    let active = true;
    const onUpdate = (info: CustomerInfo) => {
      if (active) setCustomerInfo(info);
    };

    Purchases.configure({ apiKey });
    configuredRef.current = true;
    Purchases.addCustomerInfoUpdateListener(onUpdate);

    refresh()
      .catch(() => {
        // Falha silenciosa: mantém estado free, não derruba o app.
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
        // Cancelamento do usuário é fluxo normal — não é erro.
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

/** Acessa o contexto de billing. Deve ser usado dentro de `<BillingProvider>`. */
export function useBilling(): BillingContextValue {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling deve ser usado dentro de <BillingProvider>');
  return ctx;
}

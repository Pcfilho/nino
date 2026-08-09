import type { ReactNode } from 'react';
import { AuthProvider } from '@/auth/AuthProvider';
import { BillingProvider } from '@/billing/BillingProvider';

export function ModuleProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider><BillingProvider>{children}</BillingProvider></AuthProvider>
  );
}

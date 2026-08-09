import type { ReactNode } from 'react';

import { Banner, Loading, Screen } from '@/components/ui';

import type { FormScreenIds } from './ids';

export interface FormSeedGateProps {
  ids: FormScreenIds;
  seeded: boolean;
  loading: boolean;
  message: string;
  children: ReactNode;
}

export function FormSeedGate({ ids, seeded, loading, message, children }: FormSeedGateProps) {
  if (seeded) return <>{children}</>;

  return (
    <Screen variant="form" testID={ids.screen} scrollTestID={ids.scroll}>
      {loading ? (
        <Loading testID={ids.loading} />
      ) : (
        <Banner tone="error" testID={ids.notFound} message={message} />
      )}
    </Screen>
  );
}

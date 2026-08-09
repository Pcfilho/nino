import { useEffect, useState } from 'react';

import { getLatestCartoon } from '@/lib/localCartoon';
import { getPendingGeneration } from '@/lib/pendingGeneration';


export type AnonReturnDestination = '/onboarding' | '/capture' | '/anon-home';

export interface AnonReturnState {
  resolving: boolean;
  destination: AnonReturnDestination;
}

export async function resolveAnonReturnDestination(): Promise<AnonReturnDestination> {
  try {
    if (await getLatestCartoon()) return '/anon-home';
    if (await getPendingGeneration()) return '/capture';
    return '/onboarding';
  } catch {
    return '/onboarding';
  }
}

export function useAnonReturn(enabled = true): AnonReturnState {
  const [state, setState] = useState<AnonReturnState>({
    resolving: true,
    destination: '/onboarding',
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void (async () => {
      const destination = await resolveAnonReturnDestination();
      if (!cancelled) setState({ resolving: false, destination });
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}

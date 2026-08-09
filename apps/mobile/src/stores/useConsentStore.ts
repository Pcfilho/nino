import { create } from 'zustand';

import type { Consent } from '@nino/shared';

interface ConsentState {
  consent: Consent | null;
  setConsent: (consent: Consent) => void;
  reset: () => void;
}

export const useConsentStore = create<ConsentState>((set) => ({
  consent: null,
  setConsent: (consent) => set({ consent }),
  reset: () => set({ consent: null }),
}));

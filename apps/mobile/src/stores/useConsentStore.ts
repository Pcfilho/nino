import { create } from 'zustand';

import type { Consent } from '@nino/shared';

// Consentimento LGPD da sessão (#116, #338).
//
// Antes o `Consent` vivia num useState dentro de `/capture`, e por isso o consent PRECISAVA ser
// perguntado dentro daquela rota (era o único lugar que enxergava o estado). Com o sheet
// disparado pelo CTA da tela de prova (spec-06 §6), quem pergunta e quem usa a resposta são
// telas diferentes: o gesto acontece no funil, a captura acontece em `/capture`.
//
// Store de sessão de propósito: NÃO persiste em disco. Consentimento persistido silenciosamente
// entre instalações/versões é o oposto do que a lei pede (específico e inequívoco), e a
// `policyVersion` existe justamente pra invalidar aceite antigo quando a copy muda. Dentro da
// mesma sessão, porém, quem já aceitou não é perguntado de novo.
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

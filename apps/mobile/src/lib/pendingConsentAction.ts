import type { Consent } from '@nino/shared';

// #338: a ação que esperava o consent virou MÓDULO, não `useRef` — a rota `/consent` desmonta a
// tela de origem enquanto o sheet está em tela, e um ref local morreria nesse intervalo. Não
// persiste em disco de propósito (mesma razão do `useConsentStore`): é intenção de sessão.
let pendingAction: ((consent: Consent) => void) | null = null;

export function setPendingConsentAction(action: (consent: Consent) => void) {
  pendingAction = action;
}

/** Lê e zera a ação pendente — quem consome decide se ela roda (aceite) ou é descartada (recusa). */
export function takePendingConsentAction() {
  const action = pendingAction;
  pendingAction = null;
  return action;
}

/** Só para teste: evita que uma ação pendurada por um teste vaze para o próximo (módulo é singleton). */
export function clearPendingConsentActionForTests() {
  pendingAction = null;
}

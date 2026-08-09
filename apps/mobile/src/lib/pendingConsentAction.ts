import type { Consent } from '@nino/shared';

let pendingAction: ((consent: Consent) => void) | null = null;

export function setPendingConsentAction(action: (consent: Consent) => void) {
  pendingAction = action;
}

export function takePendingConsentAction() {
  const action = pendingAction;
  pendingAction = null;
  return action;
}

export function clearPendingConsentActionForTests() {
  pendingAction = null;
}

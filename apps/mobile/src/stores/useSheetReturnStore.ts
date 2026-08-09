import type { PermissionWarmUpKind } from '@/lib/permissionWarmUp';
import type { RatingTag } from '@/components/ui';
import type { ShareCardFormat } from '@/screens/Capture/components/ShareCard';
import { create } from 'zustand';

export type PermissionWarmUpSource = 'capture' | 'medication-calendar' | 'daily-digest';

export type ConsentSheetSource = 'capture' | 'onboarding';

export type AnotherCartoonSubject = 'same_pet' | 'other_pet';

interface AnotherCartoonAction {
  subject: AnotherCartoonSubject;
  tags: RatingTag[];
}

export type PetShareTemplate = 'identity' | 'birthday';

export type ShareIntent = 'share' | 'save';

export interface ShareChoice {
  format: ShareCardFormat;
  intent: ShareIntent;
}

export interface PetShareChoice {
  template: PetShareTemplate;
  format: ShareCardFormat;
}

interface NewCartoonAction {
  tags: RatingTag[];
}

interface SheetReturnState {
  permissionAction: { kind: PermissionWarmUpKind; source: PermissionWarmUpSource } | null;
  signUpCompleted: boolean;
  consentResolution: { source: ConsentSheetSource; accepted: boolean } | null;
  anotherCartoonAction: AnotherCartoonAction | null;
  petShareChoice: PetShareChoice | null;
  shareChoice: ShareChoice | null;
  newCartoonAction: NewCartoonAction | null;
  completePermissionWarmUp: (action: { kind: PermissionWarmUpKind; source: PermissionWarmUpSource }) => void;
  consumePermissionAction: () => void;
  completeSignUp: () => void;
  consumeSignUpCompletion: () => void;
  resolveConsent: (resolution: { source: ConsentSheetSource; accepted: boolean }) => void;
  consumeConsentResolution: () => void;
  completeAnotherCartoon: (action: AnotherCartoonAction) => void;
  consumeAnotherCartoonAction: () => void;
  completePetShareChoice: (choice: PetShareChoice) => void;
  consumePetShareChoiceAction: () => void;
  completeShareChoice: (choice: ShareChoice) => void;
  consumeShareChoiceAction: () => void;
  completeNewCartoon: (action: NewCartoonAction) => void;
  consumeNewCartoonAction: () => void;
}

export const useSheetReturnStore = create<SheetReturnState>((set) => ({
  permissionAction: null,
  signUpCompleted: false,
  consentResolution: null,
  anotherCartoonAction: null,
  petShareChoice: null,
  shareChoice: null,
  newCartoonAction: null,
  completePermissionWarmUp: (action) => set({ permissionAction: action }),
  consumePermissionAction: () => set({ permissionAction: null }),
  completeSignUp: () => set({ signUpCompleted: true }),
  consumeSignUpCompletion: () => set({ signUpCompleted: false }),
  resolveConsent: (resolution) => set({ consentResolution: resolution }),
  consumeConsentResolution: () => set({ consentResolution: null }),
  completeAnotherCartoon: (action) => set({ anotherCartoonAction: action }),
  consumeAnotherCartoonAction: () => set({ anotherCartoonAction: null }),
  completePetShareChoice: (choice) => set({ petShareChoice: choice }),
  consumePetShareChoiceAction: () => set({ petShareChoice: null }),
  completeShareChoice: (choice) => set({ shareChoice: choice }),
  consumeShareChoiceAction: () => set({ shareChoice: null }),
  completeNewCartoon: (action) => set({ newCartoonAction: action }),
  consumeNewCartoonAction: () => set({ newCartoonAction: null }),
}));

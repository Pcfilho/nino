import type { GenerationPetIdentity } from '@nino/shared';

export type TraitId = 'breed' | 'color' | 'coat';

export interface IdentityTrait {
  id: TraitId;
  value: string;
  labelKey: string | null;
}

const COAT_KEYS: Record<string, string> = {
  short: 'short',
  curto: 'short',
  medium: 'medium',
  medio: 'medium',
  médio: 'medium',
  long: 'long',
  longo: 'long',
  comprido: 'long',
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function coatLabelKey(value: string): string | null {
  const key = COAT_KEYS[normalize(value)];
  return key ? `ninoInterview.identity.coat.${key}` : null;
}

export function traitsFromIdentity(identity: GenerationPetIdentity | null): IdentityTrait[] {
  if (!identity) return [];
  const traits: IdentityTrait[] = [];
  if (identity.breedGuess?.trim()) {
    traits.push({ id: 'breed', value: identity.breedGuess.trim(), labelKey: null });
  }
  if (identity.baseColor?.trim()) {
    traits.push({ id: 'color', value: identity.baseColor.trim(), labelKey: null });
  }
  if (identity.coatLength?.trim()) {
    const value = identity.coatLength.trim();
    traits.push({ id: 'coat', value, labelKey: coatLabelKey(value) });
  }
  return traits;
}

import type { GenerationPetIdentity } from '@nino/shared';

/**
 * A abertura da entrevista devolve o que a vision JÁ viu (spec-06 §9.5): raça, cor e pelo
 * viram fichas confirmáveis por TOQUE, nunca campos de digitação. O tutor derruba a que
 * estiver errada tocando nela — correção fácil, sem teclado.
 */
export type TraitId = 'breed' | 'color' | 'coat';

export interface IdentityTrait {
  id: TraitId;
  /** Valor cru da vision (usado no perfil e no eco do plano). */
  value: string;
  /** Chave i18n quando o valor é enumerável (pelo); `null` = mostrar o valor cru. */
  labelKey: string | null;
}

/**
 * `coatLength` volta da vision como termo curto e às vezes em inglês (o contrato §2 mostra
 * `"coatLength": "short"`). Traduzimos o que é enumerável e mostramos o resto como veio, em
 * vez de exibir palavra em inglês pro tutor brasileiro.
 */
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

/** Fichas que o Nino põe na mesa. Campo nulo da vision simplesmente não vira ficha. */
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

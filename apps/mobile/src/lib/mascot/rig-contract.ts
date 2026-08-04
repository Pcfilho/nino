import type { PetSchema } from '@nino/shared';

// CONTRATO arte↔código do rig paramétrico do Nino (S4). Estes são os inputs de data-binding que
// o arquivo .riv DEVE expor (mesmos nomes), para o app dirigir o rig sem auto-rigging ("um rig,
// muitas skins"). A IA pinta a fantasia (cor/padrão); esqueleto e animação são autorais e fixos.

// Arquétipos = rigs feitos à mão por tipo de corpo. Preview A/B/C do onboarding (M1).
export const RIG_ARCHETYPES = ['cat-nenis', 'cat-timtim', 'dog-bubu'] as const;
export type RigArchetype = (typeof RIG_ARCHETYPES)[number];

// Padrões suportados pelo rig (enum data-bound no .riv).
export const RIG_PATTERNS = ['solid', 'tabby', 'bicolor', 'tricolor', 'spotted'] as const;
export type RigPattern = (typeof RIG_PATTERNS)[number];

// Estados da state machine do .riv (state machine "Nino"). M24 dirige isso pelo cuidado real.
export const RIG_STATES = ['idle', 'happy', 'sleeping', 'remind', 'celebrate'] as const;
export type RigState = (typeof RIG_STATES)[number];

export type RigInputs = {
  archetype: RigArchetype; // qual rig-arquétipo carregar
  furColor: string; // cor da pelagem (string de cor; o runtime Rive aceita)
  eyeColor: string;
  pattern: RigPattern;
  state: RigState;
};

const PT_TO_PATTERN: Record<string, RigPattern> = {
  solido: 'solid',
  sólido: 'solid',
  malhado: 'spotted',
  manchado: 'spotted',
  pintado: 'spotted',
  tigrado: 'tabby',
  rajado: 'tabby',
  bicolor: 'bicolor',
  tricolor: 'tricolor',
};

export function normalizePattern(raw: string): RigPattern {
  return PT_TO_PATTERN[raw.trim().toLowerCase()] ?? 'solid';
}

export function archetypeFor(schema: Pick<PetSchema, 'species'>): RigArchetype {
  // No spike, default por espécie. M1 escolhe entre os arquétipos (A/B/C) por tipo de corpo.
  return schema.species === 'dog' ? 'dog-bubu' : 'cat-nenis';
}

/** Mapeia o schema do pet (visão→schema) para os inputs do rig. Núcleo do caminho S4 → M4. */
export function mapPetSchemaToRig(schema: PetSchema, state: RigState = 'idle'): RigInputs {
  // baseColor/eyeColor/pattern são nullable no schema (guard); aqui só chega com pet detectado,
  // mas usamos defaults seguros por garantia de tipo.
  return {
    archetype: archetypeFor(schema),
    furColor: schema.baseColor ?? 'gray',
    eyeColor: schema.eyeColor ?? 'brown',
    pattern: normalizePattern(schema.pattern ?? 'solid'),
    state,
  };
}

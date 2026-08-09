import type { PetSchema } from '@nino/shared';


export const RIG_ARCHETYPES = ['cat-nenis', 'cat-timtim', 'dog-bubu'] as const;
export type RigArchetype = (typeof RIG_ARCHETYPES)[number];

export const RIG_PATTERNS = ['solid', 'tabby', 'bicolor', 'tricolor', 'spotted'] as const;
export type RigPattern = (typeof RIG_PATTERNS)[number];

export const RIG_STATES = ['idle', 'happy', 'sleeping', 'remind', 'celebrate'] as const;
export type RigState = (typeof RIG_STATES)[number];

export type RigInputs = {
  archetype: RigArchetype;
  furColor: string;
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
  return schema.species === 'dog' ? 'dog-bubu' : 'cat-nenis';
}

export function mapPetSchemaToRig(schema: PetSchema, state: RigState = 'idle'): RigInputs {
  return {
    archetype: archetypeFor(schema),
    furColor: schema.baseColor ?? 'gray',
    eyeColor: schema.eyeColor ?? 'brown',
    pattern: normalizePattern(schema.pattern ?? 'solid'),
    state,
  };
}

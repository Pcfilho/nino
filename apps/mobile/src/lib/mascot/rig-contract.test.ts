import type { PetSchema } from '@nino/shared';
import { mapPetSchemaToRig, normalizePattern } from './rig-contract';

const baseCat: PetSchema = {
  petDetected: true,
  confidence: 0.95,
  rejectionReason: null,
  multiplePets: false,
  species: 'cat',
  breedGuess: 'SRD',
  baseColor: 'laranja',
  pattern: 'Tigrado',
  markings: [],
  eyeColor: 'verde',
  earType: 'ereta',
  coatLength: null,
  faceShape: null,
  distinguishingFeatures: [],
  traits: [],
};

test('normalizePattern mapeia PT → enum do rig, com fallback solid', () => {
  expect(normalizePattern('Tigrado')).toBe('tabby');
  expect(normalizePattern('bicolor')).toBe('bicolor');
  expect(normalizePattern('xyz')).toBe('solid');
});

test('mapPetSchemaToRig: gato → arquétipo de gato + cores/padrão do schema', () => {
  const rig = mapPetSchemaToRig(baseCat);
  expect(rig.archetype).toBe('cat-nenis');
  expect(rig.furColor).toBe('laranja');
  expect(rig.eyeColor).toBe('verde');
  expect(rig.pattern).toBe('tabby');
  expect(rig.state).toBe('idle');
});

test('mapPetSchemaToRig: cão → arquétipo de cão e estado dirigível', () => {
  const rig = mapPetSchemaToRig({ ...baseCat, species: 'dog' }, 'celebrate');
  expect(rig.archetype).toBe('dog-bubu');
  expect(rig.state).toBe('celebrate');
});

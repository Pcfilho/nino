import type { Species } from '@nino/shared';

export const CURIOSITY_SLUGS = [
  'srdDog',
  'srdCat',
  'shihTzu',
  'poodle',
  'yorkshire',
  'pinscher',
  'golden',
  'labrador',
  'pug',
  'siames',
  'persa',
  'maineCoon',
] as const;
export type CuriositySlug = (typeof CURIOSITY_SLUGS)[number];

const SRD = 'srd' as const;

const ALIASES: readonly (readonly [string, CuriositySlug | typeof SRD])[] = [
  ['vira lata', SRD],
  ['viralata', SRD],
  ['sem raca definida', SRD],
  ['srd', SRD],
  ['mixed breed', SRD],
  ['mongrel', SRD],
  ['shih tzu', 'shihTzu'],
  ['shihtzu', 'shihTzu'],
  ['poodle', 'poodle'],
  ['yorkshire', 'yorkshire'],
  ['pinscher', 'pinscher'],
  ['golden retriever', 'golden'],
  ['labrador', 'labrador'],
  ['pug', 'pug'],
  ['siames', 'siames'],
  ['siamese', 'siames'],
  ['persa', 'persa'],
  ['persian', 'persa'],
  ['maine coon', 'maineCoon'],
  ['mainecoon', 'maineCoon'],
];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function curiositySlugForBreed(
  breed: string | null | undefined,
  species: Species | null
): CuriositySlug | null {
  if (!breed?.trim()) return null;
  const normalized = normalize(breed);
  for (const [alias, slug] of ALIASES) {
    if (!normalized.includes(alias)) continue;
    if (slug !== SRD) return slug;
    return species === 'cat' ? 'srdCat' : 'srdDog';
  }
  return null;
}

import type { Species } from '@nino/shared';

/**
 * Curiosidade de raça na entrevista (#348).
 *
 * ┌─────────────────────────────────────────────────────────────────────────────────────────┐
 * │ LEI DE CONTEÚDO — vale para QUEM ESCREVER AS PRÓXIMAS (spec-06 §10.5):                   │
 * │                                                                                          │
 * │   **NUNCA uma afirmação clínica.** Só curiosidade cultural, histórica ou de              │
 * │   comportamento. Qualquer coisa de saúde ("essa raça tende a ter o problema X",          │
 * │   "precisa de tal cuidado", "vive em média N anos") é território do Dr. Pet, com o        │
 * │   disclaimer CFMV. Uma besteira dita pelo mascote destrói a credibilidade veterinária     │
 * │   de que o Dr. Pet depende.                                                              │
 * │                                                                                          │
 * │   Registro certo: "vira-lata caramelo é praticamente o cão não-oficial do Brasil 🇧🇷".    │
 * │                                                                                          │
 * │ E **nunca gerada por IA em runtime** (decisão do Paulo, recusa registrada na #348):       │
 * │ custo por funil, latência no meio da entrevista e — o que decide — risco de afirmação     │
 * │ falsa. A lista é curada, escrita e revisada por humano, e mora em `resources.ts` como     │
 * │ qualquer outro texto do app.                                                             │
 * └─────────────────────────────────────────────────────────────────────────────────────────┘
 *
 * Raça sem curiosidade escrita **degrada em silêncio**: o componente devolve `null`, sem
 * espaço vazio e sem "em breve".
 *
 * TODO(#348): esta é a lista SEMENTE (SRD cão, SRD gato e um punhado das raças mais comuns no
 * Brasil). A curadoria completa é trabalho pendente do Paulo (`manual-paulo` na #348) — quem
 * ampliar acrescenta um slug aqui, os aliases correspondentes e o texto em pt E en.
 */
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

/** Marcador de "sem raça definida": o slug final depende da espécie (cão ou gato). */
const SRD = 'srd' as const;

/**
 * Aliases NORMALIZADOS (minúsculas, sem acento, hífen e underscore viram espaço). O palpite da
 * vision vem em texto livre ("vira-lata caramelo", "shih-tzu"), então casamos por conteúdo.
 * Ordem importa: o primeiro alias contido no palpite ganha.
 */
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

/** Slug da curiosidade para o palpite de raça, ou `null` quando não há nada escrito. */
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

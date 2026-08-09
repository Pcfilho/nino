import fs from 'node:fs';
import path from 'node:path';


const SRC = path.join(__dirname, '..');

const FUNNEL_FILES = [
  'screens/Capture/index.tsx',
  'app/anon-home.tsx',
  'app/nino-interview.tsx',
  'app/sign-up.tsx',
  'app/sign-in.tsx',
  'screens/Plan/index.tsx',
  'screens/NinoInterview/index.tsx',
  'screens/Onboarding/index.tsx',
  'screens/AnonHome/index.tsx',
  'screens/Capture/components/SingleReveal.tsx',
  'screens/Paywall/index.tsx',
];

const DECLARED_EXCEPTIONS = new Set(['screens/Capture/index.tsx']);

const DECLARED_PAYWALL_DOORS = [
  path.join('screens', 'PetProfile', 'index.tsx'),
  path.join('screens', 'DrPetChat', 'components', 'DrPetQuotaCard.tsx'),
];

const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const PAYWALL_DOOR_RE = /router\.(replace|push)\(\s*[^)]*['"]\/paywall['"]/;

function productionSourceFiles(directory: string = SRC): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return productionSourceFiles(full);
    if (!SOURCE_RE.test(entry.name) || TEST_RE.test(entry.name)) return [];
    return [path.relative(SRC, full)];
  });
}

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
}

function opensPaywall(source: string): boolean {
  return PAYWALL_DOOR_RE.test(withoutComments(source).replace(/\s+/g, ' '));
}

function paywallDoors(): string[] {
  return productionSourceFiles().filter((relativePath) =>
    opensPaywall(fs.readFileSync(path.join(SRC, relativePath), 'utf8'))
  );
}

function navigationsToPetProfile(relativePath: string): string[] {
  const source = withoutComments(fs.readFileSync(path.join(SRC, relativePath), 'utf8'));
  return source
    .split('\n')
    .filter((line) => /router\.(replace|push)\(\s*[^)]*['"]\/pet-profile['"]/.test(line))
    .map((line) => line.trim());
}

describe('aterrissagem pós-funil é a tab Hoje (#375)', () => {
  it('nenhum arquivo do funil aterrissa em /pet-profile, exceto a exceção declarada', () => {
    const offenders = FUNNEL_FILES.filter(
      (file) => !DECLARED_EXCEPTIONS.has(file) && navigationsToPetProfile(file).length > 0
    );

    expect(offenders).toEqual([]);
  });

  it('o scanner enxerga: a exceção declarada é encontrada, e é uma só', () => {
    const found = navigationsToPetProfile('screens/Capture/index.tsx');

    expect(found).toHaveLength(1);
    expect(found[0]).toContain('anonSeedRecoveryReturn');
  });

  it('as portas do paywall são exatamente as declaradas: nem falta nenhuma, nem sobra nenhuma', () => {
    expect(paywallDoors().sort()).toEqual([...DECLARED_PAYWALL_DOORS].sort());
  });

  it('nenhum arquivo do funil abre o paywall: destino, nunca passagem', () => {
    const offenders = FUNNEL_FILES.filter((file) =>
      opensPaywall(fs.readFileSync(path.join(SRC, file), 'utf8'))
    );

    expect(offenders).toEqual([]);
  });

  it('a varredura da tripwire alcança src/ recursivo, não só src/app/', () => {
    const scanned = productionSourceFiles();

    expect(scanned).toContain(path.join('screens', 'Capture', 'components', 'ShareFormatScreen.tsx'));
    expect(scanned).toContain(path.join('screens', 'Capture', 'components', 'useShareCorridorExecutor.ts'));
    expect(scanned).toContain(path.join('app', '(tabs)', '(hoje)', 'daily-digest.tsx'));

    expect(scanned.filter((file) => TEST_RE.test(file))).toEqual([]);
  });

  it('o detector reconhece uma porta, ignora comentário que a cite e não depende de quebra de linha', () => {
    expect(opensPaywall("router.push('/paywall')")).toBe(true);
    expect(opensPaywall('router.replace({ pathname: "/paywall" })')).toBe(true);

    expect(opensPaywall("  // não fazer router.push('/paywall') aqui")).toBe(false);
    expect(opensPaywall("/* nada de router.push('/paywall') */")).toBe(false);

    expect(
      opensPaywall("router.push({\n  pathname: '/paywall',\n  params: { source: 'x' },\n});")
    ).toBe(true);
  });

  it('os fechos do funil delegam ao portão, não cada um ao seu destino', () => {
    const closings: Record<string, RegExp> = {
      'screens/Capture/index.tsx': /router\.replace\('\/'\)/,
      'screens/Plan/index.tsx': /router\.replace\('\/'\)/,
      'screens/NinoInterview/index.tsx': /HOME_ROUTE = '\/daily-digest'/,
    };

    for (const [file, pattern] of Object.entries(closings)) {
      expect(fs.readFileSync(path.join(SRC, file), 'utf8')).toMatch(pattern);
    }
  });
});

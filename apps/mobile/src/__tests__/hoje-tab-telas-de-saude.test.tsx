jest.mock('@expo-google-fonts/nunito-sans', () => ({
  NunitoSans_400Regular: 'NunitoSans_400Regular',
  NunitoSans_600SemiBold: 'NunitoSans_600SemiBold',
  NunitoSans_700Bold: 'NunitoSans_700Bold',
}));
jest.mock('@expo-google-fonts/quicksand', () => ({
  Quicksand_600SemiBold: 'Quicksand_600SemiBold',
  Quicksand_700Bold: 'Quicksand_700Bold',
}));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => undefined),
  hideAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { GestureHandlerRootView: View };
});
jest.mock('@/providers/AppProviders', () => ({
  AppProviders: ({ children }: { children: import('react').ReactNode }) => children,
}));
jest.mock('@/screens/ErrorBoundary', () => ({ ErrorBoundary: () => null }));
const mockAuthState: { user: { id: string } | null; loading: boolean } = {
  user: { id: 'user-593' },
  loading: false,
};
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mockAuthState, getToken: async () => 'token-593' }),
  AuthProvider: ({ children }: { children: import('react').ReactNode }) => children,
}));

import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

import { act, renderRouter, screen } from 'expo-router/testing-library';
import { router as expoRouter } from 'expo-router';
import { Text } from 'react-native';

import '@/i18n';

import * as RootLayout from '@/app/_layout';
import * as TabsLayout from '@/app/(tabs)/_layout';
import * as HealthLayout from '@/app/(tabs)/(health)/_layout';
import * as HojeLayout from '@/app/(tabs)/(hoje)/_layout';

function makeStub(testID: string) {
  return function Stub() {
    return <Text testID={testID}>{testID}</Text>;
  };
}

const SRC = path.join(__dirname, '..');
const APP = path.join(SRC, 'app');
const GRUPO_HEALTH = path.join(APP, '(tabs)', '(health)');
const GRUPO_HOJE = path.join(APP, '(tabs)', '(hoje)');

const rotasDoGrupo = (dir: string) =>
  readdirSync(dir)
    .filter((f) => /\.tsx$/.test(f) && f !== '_layout.tsx')
    .map((f) => f.replace(/\.tsx$/, ''));

const GEMEAS = rotasDoGrupo(GRUPO_HOJE).filter((rota) =>
  rotasDoGrupo(GRUPO_HEALTH).includes(rota)
);

const LAYOUTS_REAIS: Record<string, unknown> = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/(health)/_layout': HealthLayout,
  '(tabs)/(hoje)/_layout': HojeLayout,
};

function chavesDeRota(dir: string, prefixo = ''): string[] {
  const chaves: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) chaves.push(...chavesDeRota(full, `${prefixo}${entry}/`));
    else if (/\.tsx$/.test(entry)) chaves.push(`${prefixo}${entry.replace(/\.tsx$/, '')}`);
  }
  return chaves;
}

function routeMap() {
  const map: Record<string, unknown> = {};
  for (const chave of chavesDeRota(APP)) {
    if (LAYOUTS_REAIS[chave]) {
      map[chave] = LAYOUTS_REAIS[chave];
      continue;
    }
    const nome = chave.split('/').pop()!;
    const grupo = GEMEAS.includes(nome) ? /\((health|hoje)\)\//.exec(chave)?.[1] : undefined;
    map[chave] = makeStub(grupo ? `${nome}-${grupo}-stub` : `${nome}-stub`);
  }
  return map;
}

const render = (initialUrl: string) => renderRouter(routeMap() as never, { initialUrl });

const push = (href: string) =>
  act(() => expoRouter.push({ pathname: href as never, params: { petId: 'pet-1' } }));

describe('Hoje → tela de saúde → voltar (§5.1 — a Hoje leva a gêmea dela)', () => {
  it.each([
    ['vaccinations', '/vaccinations'],
    ['weights', '/weights'],
    ['medications', '/medications'],
  ])('empurra %s DENTRO do stack da Hoje, e back devolve o digest', async (rota, href) => {
    const router = render('/daily-digest');
    await router;
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', 'daily-digest']);

    await push(href);

    expect(screen.getByTestId(`${rota}-hoje-stub`)).toBeTruthy();
    expect(screen.queryByTestId(`${rota}-health-stub`)).toBeNull();
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', rota]);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/daily-digest');
    expect(screen.getByTestId('daily-digest-stub')).toBeTruthy();
  });

  it.each([
    ['/vaccinations', '/immunization', 'immunization'],
    ['/weights', '/weight-entry', 'weight-entry'],
    ['/medications', '/medication-treatment', 'medication-treatment'],
  ])('de %s, a continuação %s também fica na Hoje', async (lista, continuacao, rota) => {
    const router = render('/daily-digest');
    await router;

    await push(lista);
    await push(continuacao);

    expect(screen.getByTestId(`${rota}-hoje-stub`)).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', rota]);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe(lista);
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/daily-digest');
  });

  it('o sheet de permissão sai do stack e devolve a agenda da Hoje', async () => {
    const router = render('/daily-digest');
    await router;

    await act(() => expoRouter.push({ pathname: '/medications', params: { petId: 'pet-1' } }));
    await act(() =>
      expoRouter.push({ pathname: '/permission-warmup', params: { kind: 'notifications' } })
    );
    expect(router.getPathname()).toBe('/permission-warmup');
    expect(router.getSegments()).toEqual(['permission-warmup']);

    await act(() => expoRouter.back());
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', 'medications']);
  });
});

describe('a gêmea não rouba o endereço canônico (§5.1 — Saúde continua a tab dona)', () => {
  it('de dentro de Saúde, a cadeia inteira fica em Saúde', async () => {
    const router = render('/health');
    await router;

    await act(() => expoRouter.push({ pathname: '/vaccinations', params: { petId: 'pet-1' } }));
    expect(screen.getByTestId('vaccinations-health-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'vaccinations']);

    await act(() => expoRouter.push({ pathname: '/immunization', params: { petId: 'pet-1' } }));
    expect(screen.getByTestId('immunization-health-stub')).toBeTruthy();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'immunization']);

    await act(() => expoRouter.back());
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/health');
  });

  it.each([
    ['deep link frio', '/vaccinations'],
    ['funil (a entrevista do Nino)', '/nino-interview'],
    ['Perfil', '/pet-profile'],
  ])('de %s, /vaccinations resolve para Saúde', async (_origem, inicial) => {
    const router = render(inicial);
    await router;
    if (inicial !== '/vaccinations') await act(() => expoRouter.push('/vaccinations'));

    expect(screen.getByTestId('vaccinations-health-stub')).toBeTruthy();
    expect(screen.queryByTestId('vaccinations-hoje-stub')).toBeNull();
    expect(router.getSegments()).toEqual(['(tabs)', '(health)', 'vaccinations']);
  });
});

const PARADAS = new Set([
  '/daily-digest',
  '/health',
  '/dr-pet',
  '/pet-profile',
  '/',
]);

function arquivosDe(dir: string): string[] {
  const saida: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) saida.push(...arquivosDe(full));
    else if (/\.tsx?$/.test(entry) && !/\.(test|spec)\.tsx?$/.test(entry)) saida.push(full);
  }
  return saida;
}

function telaDaRota(arquivo: string): string | null {
  const fonte = readFileSync(arquivo, 'utf8');
  return /from '(@\/screens\/[^']+)'/.exec(fonte)?.[1] ?? null;
}

function navegacoesDe(pastaTela: string): {
  hrefs: Set<string>;
  ilegiveis: string[];
  telasVizinhas: Set<string>;
} {
  const hrefs = new Set<string>();
  const ilegiveis: string[] = [];
  const telasVizinhas = new Set<string>();
  for (const arquivo of arquivosDe(pastaTela)) {
    const fonte = readFileSync(arquivo, 'utf8');
    for (const vizinha of fonte.matchAll(/from '@\/screens\/([^'/]+)/g))
      telasVizinhas.add(vizinha[1]);
    const chamada = /router\.(?:push|replace|navigate)\s*\(/g;
    let m: RegExpExecArray | null;
    while ((m = chamada.exec(fonte))) {
      let i = m.index + m[0].length;
      let profundidade = 1;
      while (i < fonte.length && profundidade > 0) {
        if (fonte[i] === '(') profundidade += 1;
        else if (fonte[i] === ')') profundidade -= 1;
        i += 1;
      }
      const argumento = fonte.slice(m.index + m[0].length, i - 1);
      const achados = [...argumento.matchAll(/'(\/[^']*)'/g)].map((achado) => achado[1]);
      if (achados.length === 0)
        ilegiveis.push(`${path.relative(SRC, arquivo)} — ${argumento.trim().slice(0, 60)}`);
      for (const href of achados) hrefs.add(href);
    }
  }
  return { hrefs, ilegiveis, telasVizinhas };
}

describe('as gêmeas cobrem o fecho transitivo do que a Hoje alcança (§5.1)', () => {
  it('toda rota empurrada de dentro de uma gêmea (ou do digest) tem gêmea na Hoje', () => {
    const rotasDaHoje = new Set(rotasDoGrupo(GRUPO_HOJE));
    const rotasDoRaiz = new Set(
      readdirSync(APP)
        .filter((f) => /\.tsx$/.test(f))
        .map((f) => f.replace(/\.tsx$/, ''))
    );

    const visitadas = new Set<string>();
    const ilegiveis: string[] = [];
    const faltando: string[] = [];
    const fila = [path.join(SRC, 'screens', 'DailyDigest')];
    const jaAndadas = new Set(fila);

    const enfileirar = (pastaTela: string) => {
      if (jaAndadas.has(pastaTela)) return;
      jaAndadas.add(pastaTela);
      fila.push(pastaTela);
    };

    while (fila.length > 0) {
      const pasta = fila.shift()!;
      const { hrefs, ilegiveis: cegos, telasVizinhas } = navegacoesDe(pasta);
      ilegiveis.push(...cegos);
      for (const vizinha of telasVizinhas) enfileirar(path.join(SRC, 'screens', vizinha));

      for (const href of hrefs) {
        if (PARADAS.has(href)) continue;
        const nome = href.slice(1);
        if (rotasDoRaiz.has(nome)) continue;
        visitadas.add(nome);
        if (!rotasDaHoje.has(nome)) {
          faltando.push(href);
          continue;
        }
        const tela = telaDaRota(path.join(GRUPO_HOJE, `${nome}.tsx`));
        if (tela) enfileirar(path.join(SRC, tela.replace('@/', '')));
      }
    }

    expect(ilegiveis).toEqual([]);
    expect({ semGemea: faltando }).toEqual({ semGemea: [] });
    expect(GEMEAS.filter((rota) => !visitadas.has(rota))).toEqual([]);
    expect(GEMEAS.length).toBeGreaterThan(0);
  });

  it('cada gêmea re-exporta a MESMA tela que a rota de Saúde, e as duas estão declaradas', () => {
    const layoutHoje = readFileSync(path.join(GRUPO_HOJE, '_layout.tsx'), 'utf8');
    const layoutHealth = readFileSync(path.join(GRUPO_HEALTH, '_layout.tsx'), 'utf8');

    for (const rota of GEMEAS) {
      expect(telaDaRota(path.join(GRUPO_HOJE, `${rota}.tsx`))).toBe(
        telaDaRota(path.join(GRUPO_HEALTH, `${rota}.tsx`))
      );
      expect(layoutHoje).toContain(`name="${rota}"`);
      expect(layoutHealth).toContain(`name="${rota}"`);
    }
  });
});

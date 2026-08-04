// ============================================================================================
// LACUNA §5.1 DE `docs/design/navegacao.md` — "telas com duas tabs de origem" — a cerca.
//
// `/vaccinations`, `/weights` e `/medications` são empurradas de Saúde E de Hoje. A lei fechou a
// lacuna duplicando as telas no stack de Hoje (`app/(tabs)/(hoje)/_layout.tsx` guarda o porquê).
// Este arquivo prova as três afirmações de que a decisão depende — e cada uma existe porque a
// outra não a cobre:
//
//   1. COMPORTAMENTO: da Hoje, o push fica no stack da Hoje e `back()` devolve o digest. É a
//      promessa do balde 2 ("voltar devolve ao contexto de origem"), medida no router de verdade.
//   2. PROPRIEDADE DO ENDEREÇO: de fora dos dois grupos (deep link, funil, Perfil), `/vaccinations`
//      continua resolvendo para `(health)`. A gêmea NÃO pode roubar o endereço canônico.
//   3. FECHO TRANSITIVO: toda rota empurrada de dentro de uma gêmea tem gêmea também. Gêmea
//      parcial é pior que nenhuma — o tutor cai fora do stack MAIS FUNDO, no meio do formulário.
//
// A nº 3 é lida da FONTE, não do grafo: um teste de navegação só vê os caminhos que ele mesmo
// percorre, e o defeito que ele precisa pegar é uma rota que alguém acrescentar amanhã.
// ============================================================================================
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
// #374: o shell de tabs é área autenticada. Sessão MUTÁVEL de propósito, mesmo que este arquivo só
// use a autenticada — mock congelado apaga a dependência junto com o defeito
// (docs/agents/cercas-de-teste.md).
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

// As seis gêmeas, colhidas do disco: são exatamente os nomes de rota que existem NOS DOIS grupos.
// Escrever a lista à mão seria uma segunda fonte de verdade, e a primeira que divergisse ganharia
// em silêncio. Assim o conjunto é uma OBSERVAÇÃO do app, e os testes abaixo cobram o que ela deve
// ser.
const GEMEAS = rotasDoGrupo(GRUPO_HOJE).filter((rota) =>
  rotasDoGrupo(GRUPO_HEALTH).includes(rota)
);

// O grafo sob teste sai do DISCO, não de uma lista escrita aqui — e isso é o que separa esta cerca
// de uma que dá verde por construção. Com o mapa à mão, apagar `app/(tabs)/(hoje)/weights.tsx`
// deixava os testes de comportamento VERDES: eles montavam a rota que o mapa declarava, não a que o
// app tem. Lendo o disco, apagar a gêmea faz o push cair em `(health)` e o teste fica vermelho no
// lugar certo (`docs/agents/cercas-de-teste.md`: mock que devolve valor fixo apaga o defeito junto
// com a dependência).
//
// Os quatro `_layout` que decidem (raiz, `(tabs)`, `(health)`, `(hoje)`) são os módulos REAIS; todo
// o resto vira stub, porque o que se audita aqui é o GRAFO, não o conteúdo de cada tela.
//
// A ORDEM DOS GRUPOS É PARTE DO TESTE, não estética: quando o href não traz grupo e o grupo atual
// não tem a rota, o expo-router pega a primeira correspondência da árvore. Aqui a árvore é montada
// em ordem alfabética — `(dr-pet)`, `(health)`, `(hoje)`, `(pet-profile)` — e é por isso que
// `(health)` fica com o endereço canônico. Um rename de grupo que inverta essa ordem aparece como
// vermelho no bloco "não rouba o endereço canônico".
const LAYOUTS_REAIS: Record<string, unknown> = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/(health)/_layout': HealthLayout,
  '(tabs)/(hoje)/_layout': HojeLayout,
};

/** Chaves de rota como o `renderRouter` as espera, colhidas do diretório real de `src/app`. */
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
    // Só a gêmea carrega o GRUPO no testID (`vaccinations-hoje-stub` ×
    // `vaccinations-health-stub`): é assim que uma asserção de conteúdo distingue as duas cópias
    // sem depender só dos segmentos. As demais telas ficam com o nome cru.
    const nome = chave.split('/').pop()!;
    const grupo = GEMEAS.includes(nome) ? /\((health|hoje)\)\//.exec(chave)?.[1] : undefined;
    map[chave] = makeStub(grupo ? `${nome}-${grupo}-stub` : `${nome}-stub`);
  }
  return map;
}

const render = (initialUrl: string) => renderRouter(routeMap() as never, { initialUrl });

// `it.each` entrega o href como `string`, e o expo-router tipa `pathname` como a UNIÃO das rotas
// geradas. O cast mora aqui, uma vez. O que ele afrouxa é só a conferência estática do literal — a
// existência da rota continua cobrada em runtime, pelas asserções de segmento de cada teste.
const push = (href: string) =>
  act(() => expoRouter.push({ pathname: href as never, params: { petId: 'pet-1' } }));

describe('Hoje → tela de saúde → voltar (§5.1 — a Hoje leva a gêmea dela)', () => {
  // O DEFEITO, ao contrário. Antes das gêmeas isto media
  // `['(tabs)','(health)','vaccinations']` e o `back()` caía em `/health` — o hub de Saúde, que o
  // tutor nunca visitou. Apague `app/(tabs)/(hoje)/vaccinations.tsx` para ver este teste voltar a
  // medir exatamente aquilo.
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
    // A barra de tabs continua de pé — é o critério de aceite do §3.1 para todo balde 2, e o
    // segmento `(tabs)` na primeira posição é a forma mecânica de afirmá-lo: rota que engolisse o
    // shell nasceria irmã do grupo, sem ele.
    expect(router.getSegments()).toEqual(['(tabs)', '(hoje)', rota]);
    expect(expoRouter.canGoBack()).toBe(true);

    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/daily-digest');
    expect(screen.getByTestId('daily-digest-stub')).toBeTruthy();
  });

  // A gêmea PARCIAL, que é o modo de falha caro: sem a gêmea da continuação, o push de dentro da
  // gêmea saltava para `(health)` e o `back` despejava o tutor no hub de Saúde — mais fundo e mais
  // surpreendente que o defeito original. Cada par abaixo é uma lista e a continuação dela.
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

    // Duas voltas: o formulário devolve a lista, a lista devolve o digest. A pilha inteira é da
    // Hoje, e é isso que a lacuna pedia.
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe(lista);
    await act(() => expoRouter.back());
    expect(router.getPathname()).toBe('/daily-digest');
  });

  // `/permission-warmup` é sheet (§4.2) e NÃO tem gêmea de propósito — sheet não pertence a stack
  // nenhum. A prova de que isso não quebra a pilha da Hoje: ela abre no raiz e devolve a agenda
  // gêmea, não o hub de Saúde.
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
  // Da Saúde, tudo continua na Saúde: a gêmea não pode contaminar o stack de quem já é dono.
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

  // A afirmação nº 2, e ela é a que segura a §4 de pé: quem chega de FORA dos dois grupos continua
  // caindo em Saúde. Se um rename de grupo inverter a ordem alfabética, é aqui que aparece.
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

// ============================================================================================
// A CERCA DE FONTE — o fecho transitivo, que o teste de navegação não consegue cobrar.
//
// Ela lê o código, não o grafo, porque o defeito que precisa pegar ainda não existe: alguém
// acrescenta um `router.push` numa das seis telas gêmeas (ou uma linha nova no digest), esquece a
// gêmea, e o tutor passa a cair fora do stack da Hoje sem nenhum teste ficar vermelho.
// ============================================================================================
/** Rotas que ENCERRAM a caminhada, e o motivo de cada classe está na lei. */
const PARADAS = new Set([
  // Raízes de tab: trocar de tab para uma RAIZ é balde 1, decisão deliberada (§2).
  '/daily-digest',
  '/health',
  '/dr-pet',
  '/pet-profile',
  // O portão do `app/index.tsx`, que decide funil × shell — não é tela.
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

/** O `@/screens/X` que um arquivo de rota re-exporta. */
function telaDaRota(arquivo: string): string | null {
  const fonte = readFileSync(arquivo, 'utf8');
  return /from '(@\/screens\/[^']+)'/.exec(fonte)?.[1] ?? null;
}

/**
 * Os hrefs que uma pasta de tela navega — `push`/`replace`/`navigate`, em qualquer das formas
 * usadas no repo (string literal ou objeto com `pathname`).
 *
 * Devolve também o que NÃO conseguiu ler: uma chamada com destino em variável passaria batida e a
 * cerca daria verde por cegueira, que é o modo de falha que `docs/agents/cercas-de-teste.md`
 * nomeia. Aqui isso vira falha explícita em vez de silêncio.
 *
 * Colhe TODOS os literais `'/…'` de cada chamada, não o primeiro: o `NextCareCard` escolhe o
 * destino num ternário DENTRO do `pathname` (`kind === 'medication' ? '/medications' :
 * '/vaccinations'`), e ler só o primeiro perderia metade dos destinos calada. Colher demais custa
 * um vermelho para investigar; colher de menos custa o defeito de volta.
 */
function navegacoesDe(pastaTela: string): {
  hrefs: Set<string>;
  ilegiveis: string[];
  telasVizinhas: Set<string>;
} {
  const hrefs = new Set<string>();
  const ilegiveis: string[] = [];
  // Uma tela navega também pelo que ela MONTA de outra pasta: o `DailyDigest` empurra
  // `/nino-evolution` pelo `NinoBondCard`, que mora em `@/screens/NinoEvolution/components`. Sem
  // seguir esses imports a cerca ficaria cega para uma classe inteira de origem — a mais fácil de
  // acrescentar sem pensar.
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
    // A raiz da caminhada é a própria Hoje: o digest é quem origina tudo isto.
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
        // Rota de RAIZ (sheet ou funil) não pertence a stack nenhum (§4.2): encerra o ramo.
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

    // Cega é pior que vermelha: um destino que a cerca não sabe ler é um buraco por onde o defeito
    // volta sem sintoma.
    expect(ilegiveis).toEqual([]);
    // A mensagem importa mais que a asserção aqui: quem quebrar isto precisa saber que o conserto
    // é criar `app/(tabs)/(hoje)/<rota>.tsx`, não relaxar o teste.
    expect({ semGemea: faltando }).toEqual({ semGemea: [] });
    // O outro lado: gêmea que nada alcança é gêmea morta, e lista que não encolhe vira permissão
    // (mesma lei do débito nomeado nos `scripts/check-*.js`). `visitadas` traz também rotas próprias
    // da Hoje (`/nino-evolution`) — por isso é inclusão, não igualdade.
    expect(GEMEAS.filter((rota) => !visitadas.has(rota))).toEqual([]);
    expect(GEMEAS.length).toBeGreaterThan(0);
  });

  it('cada gêmea re-exporta a MESMA tela que a rota de Saúde, e as duas estão declaradas', () => {
    const layoutHoje = readFileSync(path.join(GRUPO_HOJE, '_layout.tsx'), 'utf8');
    const layoutHealth = readFileSync(path.join(GRUPO_HEALTH, '_layout.tsx'), 'utf8');

    for (const rota of GEMEAS) {
      // Gêmea que aponta para outra tela deixa de ser gêmea e vira uma segunda tela com o mesmo
      // endereço — o pior dos dois mundos.
      expect(telaDaRota(path.join(GRUPO_HOJE, `${rota}.tsx`))).toBe(
        telaDaRota(path.join(GRUPO_HEALTH, `${rota}.tsx`))
      );
      // `<Stack.Screen>` sem declaração = header do `screenOptions` do grupo, que é
      // `headerShown: false`: a tela abriria sem título e sem botão de voltar nenhum.
      expect(layoutHoje).toContain(`name="${rota}"`);
      expect(layoutHealth).toContain(`name="${rota}"`);
    }
  });
});

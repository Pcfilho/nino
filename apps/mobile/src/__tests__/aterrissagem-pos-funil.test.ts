import fs from 'node:fs';
import path from 'node:path';

// ============================================================================================
// #375 · A ATERRISSAGEM PÓS-FUNIL É A TAB HOJE — e este arquivo cerca a metade que os testes de
// comportamento não alcançam.
//
// Os dois caminhos VIVOS já têm cerca comportamental (`capture.test.tsx` para a saída da captura,
// `screens/Plan/index.test.tsx` para o fecho do plano). O que sobra é o critério de aceite nº3:
// *"nenhum caminho do funil termina em /pet-profile POR HERANÇA"* — uma afirmação sobre AUSÊNCIA,
// através de arquivos, incluindo os que ainda não existem.
//
// Cerca contra ausência não se escreve com teste de comportamento: para afirmar que NÃO há um
// terceiro caminho, seria preciso enumerar os caminhos — e o defeito é justamente o caminho que
// ninguém enumerou. Por isso esta lê a FONTE, no mesmo espírito do `botaoSemEmoji.test.ts` (#257),
// que cerca a combinação de duas coisas que vivem em arquivos diferentes.
//
// A pergunta que valida esta cerca, na formulação do handbook: *o que aconteceria se alguém
// "padronizasse" o código?* Resposta: ao adicionar uma tela nova ao funil, o reflexo é copiar o
// `router.replace` do vizinho — e o vizinho, por anos, apontou para `/pet-profile`. É assim que a
// herança volta, sem ninguém decidir nada.
// ============================================================================================

const SRC = path.join(__dirname, '..');

/**
 * O funil, declarado. Não é varredura do app inteiro de propósito: `/pet-profile` é destino
 * legítimo em telas de CONSULTA (a carteira de vacinação empurra para lá, por exemplo), e uma
 * cerca que reprovasse isso seria reprovada por quem a lesse — que é como cerca morre.
 */
const FUNNEL_FILES = [
  // #572: a captura deixou de ser um arquivo de ROTA de 1326 linhas. `app/capture.tsx` virou o
  // re-export de três linhas que esta mesma lista já descreve abaixo como "incapaz de conter o
  // padrão" — a navegação mora em `screens/`, e é lá que a cerca precisa olhar.
  'screens/Capture/index.tsx',
  'app/anon-home.tsx',
  'app/nino-interview.tsx',
  'app/sign-up.tsx',
  'app/sign-in.tsx',
  // #375 (review): a primeira lista tinha `app/onboarding.tsx`, `app/plan.tsx` e
  // `app/share-format.tsx`, que são re-exports de TRÊS LINHAS — incapazes de conter o padrão. A
  // lista parecia longa e auditava menos do que aparentava. A navegação dessas telas mora em
  // `screens/`, e é lá que a cerca precisa olhar.
  'screens/Plan/index.tsx',
  'screens/NinoInterview/index.tsx',
  'screens/Onboarding/index.tsx',
  'screens/AnonHome/index.tsx',
  'screens/Capture/components/SingleReveal.tsx',
  // O Paywall CONTINUA nesta lista depois do #502, e o papel dele mudou de lado: ele deixou de ser
  // código órfão e virou DESTINO do shell (balde 2, push no stack de Perfil). O que a lista cobra
  // dele agora é a metade que sempre importou — que ele não invente aterrissagem própria.
  'screens/Paywall/index.tsx',
];

/**
 * A ÚNICA exceção, e ela é declarada porque tem razão própria: o botão de recuperação do seed
 * (`pet-seed-create-profile`) promete "criar perfil" no rótulo. O seed falhou, então não existe
 * pet — mandar para Hoje entregaria uma casa sem morador e quebraria o que o botão prometeu. Isto
 * é destino EXPLÍCITO, não herança, que é exatamente a distinção que o critério nº3 faz.
 *
 * `screens/Paywall/index.tsx` SAIU desta lista no #502, e saiu pelo caminho que a tripwire abaixo
 * prescrevia: ele ganhou porta, então as duas aterrissagens dele voltaram para a mesa e foram
 * pagas. Os dois `router.replace('/pet-profile')` (dispensa e entitlement ativo) viraram um
 * `leave()` que volta pela PILHA — ele é push agora — e delega ao portão quando não há pilha. A
 * exceção com prazo venceu no prazo, que é a única coisa que separa prazo de promessa.
 */
const DECLARED_EXCEPTIONS = new Set(['screens/Capture/index.tsx']);

/**
 * #502 · AS PORTAS DO PAYWALL, DECLARADAS.
 *
 * A tripwire anterior afirmava "nenhuma porta" e mandava revisitar as aterrissagens no dia em que
 * uma nascesse. Nasceram duas, e a cerca troca de forma sem trocar de trabalho: em vez de contar
 * ZERO portas, ela passa a exigir que o conjunto de portas seja EXATAMENTE este.
 *
 * Por que inventário e não "pelo menos uma": `docs/product/monetization.md` (regra de ouro) diz
 * onde o lock PODE morar — superfícies de desejo — e onde ele NUNCA pode: dentro do loop de
 * cuidado (confirmar dose, vacina, peso) e no histórico médico, grátis desde 2026-07-22. Uma cerca
 * que só cobrasse a existência da porta deixaria passar a sexta porta, plantada na tela de
 * confirmar dose por alguém convicto de estar ajudando na conversão. Porta nova = linha nova aqui
 * = decisão declarada.
 */
const DECLARED_PAYWALL_DOORS = [
  // A porta permanente: a linha "Nino Pro" no documento do pet (lacuna §5.3 de `navegacao.md`).
  path.join('screens', 'PetProfile', 'index.tsx'),
  // A porta contextual que o canon nomeia (CTA de conversão nº3, "limite do Dr. Pet"): o card que
  // ocupa o lugar do input quando a cota do dia fecha. Pro nunca a vê.
  path.join('screens', 'DrPetChat', 'components', 'DrPetQuotaCard.tsx'),
];

/**
 * #580: a varredura de PORTAS pro paywall (tripwire abaixo) olhava só `readdirSync(SRC/app)`
 * filtrado por `.tsx` — não recursivo e só `src/app/`. Duas consequências medidas: os 17 arquivos
 * de rota em `app/(tabs)/…` ficavam de fora, e `docs/product/monetization.md:97-99` fixa o gancho
 * do paywall no GESTO DE SALVAR, que mora em `screens/Capture/components/` (`ShareFormatScreen`,
 * `useShareCorridorExecutor`). Isto é: um `router.push('/paywall')` exatamente onde o canon manda
 * entrava com a tripwire VERDE. Daqui em diante a varredura é `src/` inteiro, recursiva.
 *
 * O escopo continua sendo PORTA pro paywall — não é uma varredura de navegação em geral. A cerca
 * de `/pet-profile` acima segue com lista declarada de propósito (ver comentário do FUNNEL_FILES:
 * `/pet-profile` é destino legítimo em telas de consulta).
 */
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

// Comentário não é porta. O próprio arquivo já foi mordido pelo inverso (ver o teste dos fechos,
// abaixo: um COMENTÁRIO satisfazia um `toContain`), e aqui o risco é o espelho — um comentário que
// CITE `router.push('/paywall')` (por exemplo proibindo-o) acenderia a tripwire sem nenhuma porta
// existir, e cerca que grita à toa é cerca que alguém apaga.
//
// #502: a varredura era linha a linha, e isso fazia a cerca depender de FORMATAÇÃO — o prettier
// deste repo quebra em 100 colunas, e `router.push({ pathname: '/paywall', params: {…} })` numa
// linha longa nasceria invisível para ela. Agora os comentários somem do arquivo INTEIRO e o resto
// vira uma linha só antes do regex: quem procura porta não deveria precisar saber onde o
// formatador decidiu quebrar.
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

// #502: esta metade era a única SEM imunidade a comentário, e a diferença custou uma reprovação
// real — o `leave()` do paywall traz escrito por que as duas aterrissagens antigas em
// `/pet-profile` morreram, e a frase citava o `router.replace('/pet-profile')` que ela removeu.
// Cerca que reprova o registro do conserto ensina a apagar o registro. Continua por LINHA (o
// controle positivo abaixo lê o trecho encontrado), só que sobre a fonte já sem comentários.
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

  // CONTROLE POSITIVO, e sem ele a cerca acima é vacuamente verde: um regex quebrado, um caminho
  // de arquivo errado ou um `readFileSync` que lesse a coisa errada devolveriam zero para tudo, e
  // o teste passaria eternamente sobre um funil inteiro apontando para o Perfil. Esta asserção
  // prova que o scanner ENXERGA o padrão que ele procura — usando a única ocorrência que deve
  // mesmo existir.
  it('o scanner enxerga: a exceção declarada é encontrada, e é uma só', () => {
    const found = navigationsToPetProfile('screens/Capture/index.tsx');

    expect(found).toHaveLength(1);
    expect(found[0]).toContain('anonSeedRecoveryReturn');
  });

  // ==========================================================================================
  // TRIPWIRE DO PAYWALL (#375 → #502). A versão anterior afirmava "o paywall continua sem porta;
  // se ganhar uma, as aterrissagens dele voltam pra mesa". Ele ganhou duas, as aterrissagens
  // voltaram e foram pagas (ver `DECLARED_EXCEPTIONS`), e a cerca assume a forma que a decisão
  // pede: o inventário de portas é EXATAMENTE o declarado.
  //
  // Reverta a linha "Nino Pro" do Perfil ou o default de `onPressUpgrade` do card de cota e este
  // teste fica vermelho por FALTA. Plante um lock na confirmação de dose, no histórico médico ou
  // em qualquer tela do loop de cuidado e ele fica vermelho por SOBRA — que é o defeito que a
  // regra de ouro do canon proíbe e que nenhum teste de tela pegaria, porque cada tela sozinha
  // pareceria correta.
  // ==========================================================================================
  it('as portas do paywall são exatamente as declaradas: nem falta nenhuma, nem sobra nenhuma', () => {
    expect(paywallDoors().sort()).toEqual([...DECLARED_PAYWALL_DOORS].sort());
  });

  // A metade que a #375 escreveu e o #502 mantém intacta: o paywall é DESTINO, nunca PASSAGEM
  // (`docs/product/monetization.md`, emenda 2026-07-22, decisão 4 — o desempate do Paulo entre a
  // regra de ouro e o soft paywall pós-reveal). Rotear o paywall de volta para dentro do funil é a
  // regressão específica que esta asserção existe para pegar, e ela é mais estreita que a de cima
  // de propósito: mesmo que alguém DECLARE a porta nova ali em cima, o funil continua proibido.
  it('nenhum arquivo do funil abre o paywall: destino, nunca passagem', () => {
    const offenders = FUNNEL_FILES.filter((file) =>
      opensPaywall(fs.readFileSync(path.join(SRC, file), 'utf8'))
    );

    expect(offenders).toEqual([]);
  });

  // CONTROLE POSITIVO DA TRIPWIRE (#580). A asserção de inventário depende de a varredura ALCANÇAR
  // os lugares que importam: um `readdirSync` não recursivo em `src/app/` devolvia `[]` para
  // sempre, e foi assim que o furo anterior sobreviveu. Hoje o `[]` nem passaria (o inventário tem
  // duas linhas), mas a lista de lugares alcançados continua sendo a prova de que a cerca olha
  // ONDE o canon manda o gancho ficar.
  it('a varredura da tripwire alcança src/ recursivo, não só src/app/', () => {
    const scanned = productionSourceFiles();

    // O lugar onde o canon manda o gancho ficar (`docs/product/monetization.md:97-99` — gesto de
    // salvar) e um arquivo de rota em subdiretório: os dois furos da versão anterior.
    expect(scanned).toContain(path.join('screens', 'Capture', 'components', 'ShareFormatScreen.tsx'));
    expect(scanned).toContain(path.join('screens', 'Capture', 'components', 'useShareCorridorExecutor.ts'));
    expect(scanned).toContain(path.join('app', '(tabs)', '(hoje)', 'daily-digest.tsx'));

    // E não varre teste: uma porta plantada num teste não é porta pro tutor.
    expect(scanned.filter((file) => TEST_RE.test(file))).toEqual([]);
  });

  it('o detector reconhece uma porta, ignora comentário que a cite e não depende de quebra de linha', () => {
    expect(opensPaywall("router.push('/paywall')")).toBe(true);
    expect(opensPaywall('router.replace({ pathname: "/paywall" })')).toBe(true);

    // Comentário de linha e de bloco que CITAM a porta (o app tem os dois, inclusive proibindo-a).
    expect(opensPaywall("  // não fazer router.push('/paywall') aqui")).toBe(false);
    expect(opensPaywall("/* nada de router.push('/paywall') */")).toBe(false);

    // #502: a forma que o prettier produz quando a chamada passa de 100 colunas. A versão linha a
    // linha desta cerca devolvia `false` aqui — uma porta real, invisível.
    expect(
      opensPaywall("router.push({\n  pathname: '/paywall',\n  params: { source: 'x' },\n});")
    ).toBe(true);
  });

  // A outra metade do critério nº3: os fechos do funil não inventam destino cada um. A asserção é
  // sobre a LINHA de navegação, não sobre o arquivo conter a string — a primeira versão usava
  // `toContain('/daily-digest')` no arquivo inteiro, e o review mostrou que um COMENTÁRIO
  // satisfazia isso: revertendo a navegação, o teste continuava verde.
  it('os fechos do funil delegam ao portão, não cada um ao seu destino', () => {
    const closings: Record<string, RegExp> = {
      'screens/Capture/index.tsx': /router\.replace\('\/'\)/,
      'screens/Plan/index.tsx': /router\.replace\('\/'\)/,
      // A entrevista fecha em `/daily-digest` direto, e isso é correto: ela só roda com sessão E
      // com pet (guards #479 e #485), então as duas incógnitas que o portão resolveria já estão
      // resolvidas quando ela termina.
      'screens/NinoInterview/index.tsx': /HOME_ROUTE = '\/daily-digest'/,
    };

    for (const [file, pattern] of Object.entries(closings)) {
      expect(fs.readFileSync(path.join(SRC, file), 'utf8')).toMatch(pattern);
    }
  });
});

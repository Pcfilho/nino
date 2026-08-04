#!/usr/bin/env node
// A fronteira do componente é o BALÃO (`docs/design/components/nino-guide.md` §1): tela que
// PEDE, EXPLICA, ESPERA ou LAMENTA tem fala, e fala mora no balão do `NinoGuide` — quem monta
// `NinoMascot` + parágrafo centrado à mão produz o "mascote-selo", que o censo do canon (§6)
// mediu como a forma MAIS COMUM do mascote no app e que não é nem guia nem hero.
//
// Esta cerca é a que o próprio canon pede em §7.1, critério 1:
//
//   "Nenhuma tela monta mascote + texto à mão: quem tem fala importa `NinoGuide` de
//    `@/components/ui`. Cerca mecânica de review: importador novo de `NinoMascot` fora da lista
//    legítima do §6 é CHANGES até justificar."
//
// Por que MECÂNICA e não review humano: o mascote-selo não quebra teste, não quebra tipo e fica
// bonito no diff — as três violações do censo (#313, #314, #315) atravessaram meses de review
// exatamente assim. E por que IMPORTAÇÃO e não tamanho: `size={96}`/`112` são o SINTOMA (§5 N2,
// tamanho fora das três faixas 88/160/176-234); a decisão que produz o sintoma é importar o
// mascote nu numa tela que tem o que dizer.
//
// A lista abaixo é construída do CANON, não do que o repo importa hoje: importador que o canon
// não abençoa entra em DEBITO_CONHECIDO com o motivo, nunca em PERMITIDO_PELO_CANON. Silenciar
// pela allowlist é o único jeito de esta cerca virar decoração.
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;

// `import`/`export` nomeado que traz `NinoMascot`, seja qual for o especificador: caminho direto
// (`@/components/ui/NinoMascot`), relativo (`./NinoMascot`) ou barrel (`@/components/ui`).
// `export` entra junto porque re-exportar é distribuir o mascote — um barrel é exatamente isso, e
// é por essa mesma regra que acrescentar o mascote a `components/ui/index.ts` reprova aqui
// (aquele arquivo não está, e não deve estar, em nenhuma das duas listas).
const REFERENCIA_RE = /(?:import|export)\s+(?:type\s+)?\{[^}]*\bNinoMascot\b[^}]*\}\s*from\s*['"]([^'"]+)['"]/;
const REFERENCIA_RE_GLOBAL = new RegExp(REFERENCIA_RE.source, 'g');

// O mascote é importado pelo caminho do PRÓPRIO arquivo, nunca por um barrel — a regra e o que
// ela já custou estão no topo de `src/components/ui/NinoMascot.tsx` (review #180: barrel que
// arrasta `AuthProvider` → `@clerk/expo` real trava o worker do Jest). Aceitar qualquer
// especificador terminado em `/NinoMascot` cobre o alias e o relativo sem fixar a pasta, que é o
// que acabou de mudar; o que a regra recusa é o especificador de PASTA (`@/components/ui`), que é
// a forma que um "padroniza os imports" produziria.
const ESPECIFICADOR_DIRETO_RE = /\/NinoMascot$/;

// Consumidores que o canon abençoa por escrito. Cada linha cita a fonte, porque permissão sem
// fonte é permissão que ninguém consegue revogar depois.
const PERMITIDO_PELO_CANON = new Set([
  // A casa do balão. §1: "Tem fala → NinoGuide. Não tem → NinoMascot direto" — este é o único
  // arquivo onde as duas metades se encontram.
  'src/components/ui/NinoGuide.tsx',
  // `src/screens/Onboarding/components/index.ts` SAIU desta lista quando o mascote virou peça do
  // design system e mudou para `src/components/ui/NinoMascot.tsx`: aquele barrel deixou de
  // reexportá-lo (e não deve voltar a — ele arrasta o `AuthProvider`). O barrel novo,
  // `src/components/ui/index.ts`, NÃO entra no lugar dele: o mascote fica fora do barrel de
  // propósito (topo de `NinoMascot.tsx`), então acrescentá-lo lá tem que reprovar.
  //
  // O welcome (`OnboardingSteps.tsx`) SAIU desta lista no #604: o Paulo decidiu que a tela fala,
  // então ela consome `NinoGuide` e não importa mais o mascote nu. A permissão saiu junto com o
  // motivo dela — foi a própria cerca (o bloco de entrada obsoleta, lá embaixo) que cobrou.
  // §6, "legítimos": vínculo.
  'src/screens/NinoEvolution/components/NinoBondCard.tsx',
  // `src/screens/PetProfile/components/PetIdentityCard.tsx` SAIU desta lista no #502, pelo mesmo
  // caminho do header do Dr. Pet: a carteirinha continua tendo avatar de identidade, mas quem monta
  // o fallback de marca agora é o `Avatar` do design system (linha abaixo) — o cartão não importa
  // mais o mascote nu. A permissão sai junto com o motivo dela.
  //
  // Mesma linha do canon que o header do Dr. Pet — §6, "legítimo —
  // identidade, não anfitrião": o `Avatar` (`padroes-de-tela.md` §7) cai no mascote de marca
  // quando não há retrato do pet, num slot de 48pt e SEM fala. Não é mascote-selo: é o fallback
  // da doutrina "nunca vazio" (spec-03), a mesma escolha que o `EmptyState` já faz.
  'src/components/ui/Avatar.tsx',
  // `src/screens/DrPetChat/index.tsx` SAIU daqui: o header do Dr. Pet continua tendo avatar de
  // identidade, mas quem monta o fallback de marca agora é o `Avatar` do design system (linha
  // acima) — a tela não importa mais o mascote nu. A permissão sai junto com o motivo dela.
  //
  // `docs/design/direction-pack-v1.md:210`, a própria lei do anfitrião abrindo a exceção: "Onde o
  // pet do usuário é protagonista, o Nino diminui e vira coadjuvante (reveal: peek de 72pt, SEM
  // BALÃO)". Balão aqui seria o erro do disco outra vez, dois protagonistas competindo.
  'src/screens/Capture/components/SingleReveal.tsx',
]);

// Mascote-selo que JÁ EXISTE e o canon ainda não resolveu. A lista é o débito, não a permissão:
// cada migração apaga uma linha daqui, e linha que sobra depois de paga reprova (lá embaixo).
// Ela existe para a cerca valer HOJE contra importador NOVO — travar o lint de todo mundo até a
// última migração é o erro que a #313/#314 não têm autoridade para cometer em tela alheia.
const DEBITO_CONHECIDO = new Set([
  // `src/screens/DailyDigest/index.tsx` SAIU daqui com o palco da Hoje (#581): o mascote de 112pt
  // que a tela montava à mão deixou de existir, e quem carrega a presença do Nino no all-done é o
  // `NinoBondCard` em `variant="stage"` (mascote 160pt, dentro dos 140-160 do bloco normativo da
  // `spec-11-hoje-all-done.md:45`). A tela não importa mais o mascote nu, e a linha sai junto com
  // o motivo dela — que é o que este próprio arquivo cobra logo abaixo.
  // `src/app/capture.tsx` SAIU daqui com a decomposição do corredor (#572/#590): o mascote de
  // 104pt — tamanho fora do censo §6, com `capture.mascotHint` num balão montado à mão — virou
  // `NinoGuide variant="stage"` em `src/screens/Capture/components/CaptureStart.tsx`. A pergunta
  // que travava a migração ("qual enquadramento?") tinha resposta no próprio canon: mascote com
  // fala em primeira pessoa é o `stage`, 160pt, como o welcome do #604.
  //
  // `src/screens/Capture/components/GenerationSkeleton.tsx` SAIU pelo mesmo caminho, e a espera
  // NÃO esperou o §2.5: o ciclo de poses+falas é dirigido DE FORA (a tela troca `expression` e
  // `message` no mesmo tick), então o `NinoGuide` recebe o que já sabe receber. O que continua
  // faltando é o crossfade de 400ms, que é a issue #591 — capacidade do componente, não
  // impedimento da tela.
  // Conflito de canon, não débito de tela — e é do dono resolver. §1 do NinoGuide lista "empty
  // state que precisa convidar" como caso de USO do balão; `spec-03` §2/§4 é um bloco normativo em
  // sentido oposto: mascote ≥96pt ROMPENDO o blob, com título+corpo e sem balão nenhum. Duas casas,
  // duas verdades — exatamente o defeito que o próprio nino-guide.md declara como dívida no topo.
  'src/components/ui/EmptyState.tsx',
]);

function arquivosDeProducao(dir, encontrados = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      arquivosDeProducao(full, encontrados);
      continue;
    }
    if (!SOURCE_RE.test(entry.name) || TEST_RE.test(entry.name)) continue;
    encontrados.push(full);
  }
  return encontrados;
}

// Comentário que CITA a regra não é violação da regra — lição da `check-sheet-presentation.js`,
// onde um autor chegou a reescrever um comentário correto para calar um falso positivo. Aqui o
// risco é concreto: este repo comenta importação proibida em prosa (`resources.ts:11`,
// `GenerationSkeleton.tsx:23` citam `NinoMascot.tsx` por nome).
function semComentarios(fonte) {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

/** Especificadores (`from '...'`) por onde o arquivo traz o mascote. Vazio = não importa. */
function especificadoresDoMascote(full) {
  const fonte = semComentarios(readFileSync(full, 'utf8'));
  return [...fonte.matchAll(REFERENCIA_RE_GLOBAL)].map(([, especificador]) => especificador);
}

function importaMascote(full) {
  return especificadoresDoMascote(full).length > 0;
}

const relativo = (full) => path.relative(path.join(__dirname, '..'), full);

const arquivosQueImportam = arquivosDeProducao(SRC).filter(importaMascote);

const naoAutorizados = arquivosQueImportam
  .map(relativo)
  .filter((file) => !PERMITIDO_PELO_CANON.has(file) && !DEBITO_CONHECIDO.has(file));

// A segunda metade da regra: QUEM pode importar é a lista acima; POR ONDE se importa é isto. As
// duas são independentes — um consumidor legítimo importando pelo barrel continua sendo o bug do
// #180, e nenhuma allowlist de arquivo o pegaria.
const porBarrel = arquivosQueImportam.flatMap((full) =>
  especificadoresDoMascote(full)
    .filter((especificador) => !ESPECIFICADOR_DIRETO_RE.test(especificador))
    .map((especificador) => ({ file: relativo(full), especificador })),
);

// Entrada listada que já não importa o mascote: a lista descreve o repo ou não serve de nada.
// Vale para as DUAS listas, e por motivos simétricos — débito que não encolhe vira permissão, e
// permissão que sobrevive ao seu motivo vira precedente para o próximo mascote-selo.
const listadoSemImportar = [...PERMITIDO_PELO_CANON, ...DEBITO_CONHECIDO].filter((file) => {
  try {
    return !importaMascote(path.join(__dirname, '..', file));
  } catch {
    return true; // arquivo sumiu
  }
});

if (naoAutorizados.length > 0) {
  console.error('❌ NinoMascot importado direto fora da lista do canon:');
  naoAutorizados.forEach((file) => console.error(`   - ${file}`));
  console.error('   Se a tela PEDE, EXPLICA, ESPERA ou LAMENTA, ela tem fala: use <NinoGuide message={t(...)} />');
  console.error('   de @/components/ui (variant "inline" 88pt ou "stage" 160pt) — não NinoMascot + <Text>.');
  console.error('   Se não há fala (hero, avatar, peek do reveal), o uso pode ser legítimo: acrescente o arquivo a');
  console.error('   PERMITIDO_PELO_CANON em scripts/check-nino-mascot-imports.js CITANDO a linha do canon que');
  console.error('   autoriza. Sem fonte no canon, a entrada certa é DEBITO_CONHECIDO, com issue.');
  console.error('   Canon: docs/design/components/nino-guide.md §1, §5 N2, §6 e §7.1.');
  process.exit(1);
}

if (listadoSemImportar.length > 0) {
  console.error('❌ Entrada listada em check-nino-mascot-imports.js que já não importa NinoMascot:');
  listadoSemImportar.forEach((file) => console.error(`   - ${file}`));
  console.error('   Remova a linha: lista que não encolhe deixa de ser débito e vira permissão, e permissão');
  console.error('   que sobrevive ao seu motivo vira precedente para o próximo mascote-selo.');
  process.exit(1);
}

if (porBarrel.length > 0) {
  console.error('❌ NinoMascot importado por barrel, não pelo caminho do próprio arquivo:');
  porBarrel.forEach(({ file, especificador }) => console.error(`   - ${file} → '${especificador}'`));
  console.error("   Use '@/components/ui/NinoMascot' (ou './NinoMascot' entre irmãos). Barrel arrasta tudo o");
  console.error('   que ele exporta: pelo de screens/Onboarding/components isso era AuthProvider → @clerk/expo,');
  console.error('   que abre um MessagePort que nunca fecha e trava o worker do Jest (review #180).');
  console.error('   O motivo completo está no topo de src/components/ui/NinoMascot.tsx.');
  process.exit(1);
}

console.log(
  `✅ NinoMascot só onde o canon permite e só por caminho direto (${PERMITIDO_PELO_CANON.size} legítimos, ${DEBITO_CONHECIDO.size} em débito declarado)`,
);

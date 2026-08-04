#!/usr/bin/env node
// `headerShown` é responsabilidade do `_layout`, nunca do componente de tela (regra derivada 3,
// docs/design/navegacao.md §2.1) — header é propriedade da POSIÇÃO da tela no grafo, e quem sabe
// a posição é o layout. Tela que liga o próprio header é tela que sabe onde está montada, e é
// assim que ela deixa de poder mudar de lugar (#377 mediu isso na duplicação de
// `PetProfile/index.tsx`: o mesmo bloco copiado em dois ramos de render, um esquecido de sobra
// de atualizar teria feito o header sumir só num deles).
//
// Cerca mecânica citada pelo próprio doc (§3.1): "Grep: headerShown fora de app/**/_layout.tsx
// é violação da regra derivada 3." Esta cerca é esse grep, com uma lista de débito nomeado para
// os casos em que o título depende de dado que só o COMPONENTE tem (petId resolvido em runtime),
// e o `_layout` não busca.
const { readdirSync, statSync, readFileSync } = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..', 'src');
const SOURCE_RE = /\.[jt]sx?$/;
const TEST_RE = /\.(test|spec)\.[jt]sx?$/;
const LAYOUT_RE = /_layout\.[jt]sx?$/;
const HEADER_SHOWN_RE = /\bheaderShown\s*[:,}]/;
const COMENTARIO_RE = /^\s*(\/\/|\*|\/\*)/;

// Débito nomeado, não permissão: cada entrada é uma tela cujo header nativo precisa de um dado
// (nome do pet, persona da conversa) que só ela busca — levá-lo pro `_layout` duplicaria a query
// lá. Lista que não encolhe vira permissão (mesma lei do `check-sheet-presentation.js`): cada
// conversão que resolver a busca no layout apaga a própria linha daqui.
// `src/screens/DrPetChat/index.tsx` SAIU desta lista: o débito era real mas estava mal
// diagnosticado — o que dependia do fetch era só o TÍTULO, não o header. A tela passou a entregar
// o título por `navigation.setOptions()` num efeito, e `headerShown`/`headerLargeTitle` voltaram
// pro `_layout` da tab. Quem tiver o mesmo formato de débito tem o mesmo conserto disponível.
//
// `src/screens/PetShare/index.tsx` SAIU no #502, e era o último: mesmo diagnóstico errado e mesmo
// conserto — o que dependia do fetch por `petId` era só o TÍTULO ("Cards de {{name}}"). A tela
// declarava o próprio `<Stack.Screen>` TRÊS vezes (uma por ramo de render); agora
// `headerShown`/`headerLargeTitle` moram em `(tabs)/(pet-profile)/_layout.tsx` e o título vai por
// `navigation.setOptions()`. A lista ficou VAZIA, e isso é o estado que ela sempre buscou: daqui
// em diante `headerShown` fora de `_layout` reprova sem exceção nenhuma.
const DEBITO_CONHECIDO = new Map([]);

function walk(dir, achados) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, achados);
      continue;
    }
    if (!SOURCE_RE.test(entry) || TEST_RE.test(entry) || LAYOUT_RE.test(entry)) continue;

    const relativo = path.relative(path.join(__dirname, '..'), full);
    if (DEBITO_CONHECIDO.has(relativo)) continue;

    const fonte = readFileSync(full, 'utf8');
    fonte.split('\n').forEach((linha, index) => {
      // Comentário que CITA a regra (ex.: "headerShown é do _layout, nunca da tela") não é
      // violação da regra — é o registro de por que a tela NÃO a viola mais.
      if (COMENTARIO_RE.test(linha)) return;
      if (HEADER_SHOWN_RE.test(linha)) {
        achados.push({ file: relativo, line: index + 1, trecho: linha.trim() });
      }
    });
  }
}

const achados = [];
walk(RAIZ, achados);

const debitoJaPago = [...DEBITO_CONHECIDO.keys()].filter((arquivo) => {
  const full = path.join(__dirname, '..', arquivo);
  try {
    const fonte = readFileSync(full, 'utf8');
    return !fonte.split('\n').some((linha) => !COMENTARIO_RE.test(linha) && HEADER_SHOWN_RE.test(linha));
  } catch {
    return true; // arquivo sumiu = convertido
  }
});

if (achados.length > 0) {
  console.error('❌ headerShown fora do _layout:');
  achados.forEach(({ file, line, trecho }) => console.error(`   - ${file}:${line} — ${trecho}`));
  console.error('   headerShown é do _layout (docs/design/navegacao.md §2.1, regra derivada 3).');
  console.error('   Declare a opção no <Stack.Screen name="..."> do arquivo _layout.tsx da rota.');
  console.error('   Exceção só existe como débito nomeado neste script, com o motivo escrito.');
  process.exit(1);
}

if (debitoJaPago.length > 0) {
  console.error('❌ Débito já pago mas ainda listado em check-header-shown-layout.js:');
  debitoJaPago.forEach((arquivo) => console.error(`   - ${arquivo}`));
  console.error('   Remova a linha de DEBITO_CONHECIDO — lista que não encolhe deixa de ser débito e vira permissão.');
  process.exit(1);
}

console.log(`✅ headerShown só em _layout (${DEBITO_CONHECIDO.size} débito(s) nomeado(s) pendente(s))`);

#!/usr/bin/env node
// #503: `engines.node` NÃO é cerca. Sem `engine-strict` no `.npmrc` (e o `.npmrc` deste repo só
// carrega registry/auth), o pnpm apenas AVISA quando o runtime não bate — então bumpar o campo
// para `>=24` não impede ninguém de produzir verde em Node 22. E aqui o gate local é o único gate
// que existe (Actions morto por billing), o que significa que o verde do repo era produzido num
// major diferente do `node:24-slim` que a imagem de produção roda (`apps/api/Dockerfile`).
//
// Esta cerca fecha o buraco: lê o major de `.nvmrc` (fonte única — a mesma que o Dockerfile, o
// `.github/actions/setup` e a seção Toolchain dos docs declaram) e RECUSA rodar quando o
// `process.versions.node` divergir. Está prefixada em `typecheck`, `lint` e `test` da raiz e de
// cada workspace, porque `pnpm --filter <pkg> <script>` não passa pela raiz — sem isso o caminho
// por app continuaria aberto.
//
// Só o MAJOR é comparado: patch/minor divergem legitimamente entre máquina e imagem, e travar
// nisso viraria fricção sem defeito medido por trás.
const { readFileSync } = require('node:fs');
const path = require('node:path');

// Resolve pelo `__dirname`, nunca pelo cwd: a cerca roda a partir da raiz E de dentro de cada
// workspace (`node ../../scripts/check-node-version.js`), e um caminho relativo ao cwd passaria
// silenciosamente a olhar o arquivo errado — ou nenhum.
const REPO_ROOT = path.join(__dirname, '..');
const NVMRC_PATH = path.join(REPO_ROOT, '.nvmrc');

function majorEsperado() {
  const raw = readFileSync(NVMRC_PATH, 'utf8').trim().replace(/^v/, '');
  const major = raw.split('.')[0];
  if (!/^\d+$/.test(major)) {
    throw new Error(`.nvmrc não tem uma versão de Node reconhecível: ${JSON.stringify(raw)}`);
  }
  return major;
}

const esperado = majorEsperado();
const atual = process.versions.node;
const atualMajor = atual.split('.')[0];

if (atualMajor !== esperado) {
  console.error(`❌ Node ${atual} — este repo exige Node ${esperado}.x (.nvmrc, #503).`);
  console.error(
    `   O gate local é o único gate que existe, e a imagem de produção roda node:${esperado}-slim ` +
      `(apps/api/Dockerfile). Verde produzido em Node ${atualMajor} não vale como prova.`,
  );
  console.error(`   Rode:  nvm install ${esperado} && nvm use ${esperado}`);
  console.error(`   (sem nvm: instale o Node ${esperado} LTS e reabra o shell)`);
  process.exit(1);
}

console.log(`✅ Node ${atual} bate com o major ${esperado} do .nvmrc`);

#!/usr/bin/env node
const { readFileSync } = require('node:fs');
const path = require('node:path');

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

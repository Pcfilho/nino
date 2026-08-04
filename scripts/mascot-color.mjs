#!/usr/bin/env node
// Invariante de INTERIOR da família do mascote (#328, pedido do Sherlock).
//
// As réguas existentes (enquadramento por contorno alfa; IoU/XOR da Frida) operam
// sobre a máscara de alfa e são cegas a cor por construção. Este script mede o
// pixel DENTRO do alfa: pelagem e points do siamês, contra `nino-resting.png`.
//
// uso:
//   node scripts/mascot-color.mjs                    # mede a família toda
//   node scripts/mascot-color.mjs a.png b.png        # mede arquivos avulsos
//
// sai 1 se alguma peça estourar a tolerância.

import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSET_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'mobile', 'assets', 'mascot');
const ANCHOR = 'nino-resting.png';

// Bandas derivadas da distribuição dos 6 canônicos: a pelagem e os points do
// siamês têm a MESMA saturação baixa (~25) e se separam por luminância.
const OPAQUE = 250;
const MAX_SAT = 45;
const FUR_MIN_LUM = 150;
const POINT_LUM = [85, 135];

// Tolerância derivada dos 6 canônicos mergeados (maior desvio observado: 6).
const TOL = { fur: 12, warmth: 6 };

// Terceiro termo (achado do Sherlock no #328, remedição do pensando): pelagem e points
// filtram por MAX_SAT<=45, e a íris azul é exatamente o pixel mais saturado da peça —
// os dois primeiros termos são cegos a ela por construção, na mesma direção em que eram
// cegos a cor. Mede o oposto: pixels saturados de azul (b-r>=IRIS_WARM_MIN), sem filtro
// de saturação. Uma peça pode legitimamente ter zero (olhos fechados) — não dá pra
// distinguir "perdeu a íris" de "está de olhos fechados" só pelo pixel, então exige
// registro explícito em vez de inferir.
const IRIS_WARM_MIN = 25;
const IRIS_FLOOR = 800; // bem abaixo do menor caso aberto observado (duvida: 2665)
const EYES_CLOSED = new Set(['celebrating']); // conferido visualmente por peça — não é dedução

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const sat = (r, g, b) => Math.max(r, g, b) - Math.min(r, g, b);
const median = (a) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : NaN);

async function measure(file) {
  const { data } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const fur = [[], [], []];
  const pts = [[], [], []];
  let iris = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < OPAQUE) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (b - r >= IRIS_WARM_MIN) iris++;
    if (sat(r, g, b) > MAX_SAT) continue;
    const L = lum(r, g, b);
    const bucket = L >= FUR_MIN_LUM ? fur : (L >= POINT_LUM[0] && L <= POINT_LUM[1] ? pts : null);
    if (!bucket) continue;
    bucket[0].push(r); bucket[1].push(g); bucket[2].push(b);
  }

  const m = (c) => c.map(median);
  return { file: basename(file), fur: m(fur), points: m(pts), furN: fur[0].length, ptsN: pts[0].length, iris };
}

const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
const warmth = (c) => c[0] - c[2];

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(ASSET_DIR).filter((f) => f.endsWith('.png')).sort().map((f) => join(ASSET_DIR, f));

const anchor = await measure(join(ASSET_DIR, ANCHOR));
console.log(`âncora ${ANCHOR}: pelagem ${anchor.fur.join(',')} · points ${anchor.points.join(',')} · R-B ${warmth(anchor.points)} · íris ${anchor.iris}px\n`);
console.log('asset                  pelagem        Δ   points         R-B  Δwarm  íris(px)  veredito');

let failed = 0;
for (const f of files) {
  const m = await measure(f);
  const dFur = dist(m.fur, anchor.fur);
  const w = warmth(m.points);
  const dW = Math.abs(w - warmth(anchor.points));
  // nome canônico (nino-<pose>.png) decide o allowlist; arquivo avulso (nb-output/...)
  // não tem pose conhecida, então cai na regra padrão (olho aberto exigido).
  const pose = basename(f).match(/^nino-(.+)\.png$/)?.[1];
  const eyesClosedOk = pose && EYES_CLOSED.has(pose);
  const irisOk = eyesClosedOk || m.iris >= IRIS_FLOOR;
  const ok = dFur <= TOL.fur && dW <= TOL.warmth && irisOk;
  if (!ok) failed++;
  const irisLabel = eyesClosedOk ? `${m.iris} (fechado)` : `${m.iris}`;
  console.log(
    `${m.file.padEnd(22)} ${m.fur.join(',').padEnd(14)} ${String(dFur).padStart(3)}   ` +
    `${m.points.join(',').padEnd(14)} ${String(w).padStart(3)}  ${String(dW).padStart(4)}  ${irisLabel.padStart(8)}  ${ok ? 'ok' : 'FORA'}`,
  );
}

if (failed) {
  console.log(
    `\n${failed} peça(s) fora da faixa da família ` +
    `(pelagem Δ≤${TOL.fur}, R-B dos points ±${TOL.warmth}, íris ≥${IRIS_FLOOR}px salvo em EYES_CLOSED).`,
  );
  process.exit(1);
}
console.log('\ntodas dentro da faixa da família.');

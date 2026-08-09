#!/usr/bin/env node

import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSET_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'mobile', 'assets', 'mascot');
const ANCHOR = 'nino-resting.png';

const OPAQUE = 250;
const MAX_SAT = 45;
const FUR_MIN_LUM = 150;
const POINT_LUM = [85, 135];

const TOL = { fur: 12, warmth: 6 };

const IRIS_WARM_MIN = 25;
const IRIS_FLOOR = 800;
const EYES_CLOSED = new Set(['celebrating']);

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

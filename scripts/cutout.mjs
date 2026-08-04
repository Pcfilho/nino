#!/usr/bin/env node
// Remove background via Recraft (endpoint validado no pipeline v7).
// Uso: node scripts/cutout.mjs in.png out.png   — devolve WebP disfarçado; sips converte.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const [inPath, outPath] = process.argv.slice(2);
let key = process.env.RECRAFT_API_KEY;
if (!key) {
  const env = readFileSync(path.resolve(import.meta.dirname, '../apps/api/.env'), 'utf8');
  key = env.match(/^RECRAFT_API_KEY=(.+)$/m)?.[1]?.trim();
}
if (!key || !inPath || !outPath) {
  console.error('uso: node scripts/cutout.mjs in.png out.png (RECRAFT_API_KEY em apps/api/.env)');
  process.exit(1);
}

const form = new FormData();
form.append('file', new Blob([readFileSync(inPath)], { type: 'image/png' }), 'in.png');
form.append('response_format', 'b64_json');

const res = await fetch('https://external.api.recraft.ai/v1/images/removeBackground', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}` },
  body: form,
});
if (!res.ok) {
  console.error(`Recraft ${res.status}: ${(await res.text()).slice(0, 200)}`);
  process.exit(2);
}
const json = await res.json();
const tmp = outPath + '.raw';
writeFileSync(tmp, Buffer.from(json.image.b64_json, 'base64'));
execSync(`sips -s format png "${tmp}" --out "${outPath}" >/dev/null && rm "${tmp}"`);
console.log('ok:', outPath);

#!/usr/bin/env node
// Mini-CLI Nano Banana (Gemini image gen) — usa a MESMA key/créditos do apps/api.
// Uso:  node scripts/nb.mjs "prompt em inglês" [-o out.png] [--ar 1:1] [--model pro|flash] [-i ref.png]...
// Key:  GOOGLE_API_KEY no ambiente, ou em apps/api/.env
import { GoogleGenAI } from '@google/genai';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

const MODELS = {
  pro: 'gemini-3-pro-image-preview', // Nano Banana Pro (validado no pipeline v7)
  flash: 'gemini-3.1-flash-image', // Nano Banana 2 — estados/derivados baratos
};

const args = process.argv.slice(2);
const prompt = args.find((a) => !a.startsWith('-'));
const opt = (flag, dflt) => {
  const i = args.indexOf(flag);
  return i !== -1 ? args[i + 1] : dflt;
};
const refs = args.flatMap((a, i) => (a === '-i' ? [args[i + 1]] : []));
if (!prompt) {
  console.error('uso: node scripts/nb.mjs "prompt" [-o out.png] [--ar 1:1] [--model pro|flash] [-i ref.png]');
  process.exit(1);
}

let key = process.env.GOOGLE_API_KEY;
if (!key) {
  const envPath = path.resolve(import.meta.dirname, '../apps/api/.env');
  if (existsSync(envPath)) {
    const m = readFileSync(envPath, 'utf8').match(/^GOOGLE_API_KEY=(.+)$/m);
    if (m) key = m[1].trim();
  }
}
if (!key) {
  console.error('GOOGLE_API_KEY não encontrada (ambiente ou apps/api/.env). Aborta sem gastar nada.');
  process.exit(2);
}

const model = MODELS[opt('--model', 'pro')] ?? opt('--model');
const ar = opt('--ar', '1:1');
const out = opt('-o', `nb-output/nb-${Date.now()}.png`);
mkdirSync(path.dirname(out), { recursive: true });

const parts = [
  ...refs.map((r) => ({
    inlineData: {
      mimeType: r.endsWith('.jpg') || r.endsWith('.jpeg') ? 'image/jpeg' : 'image/png',
      data: readFileSync(r).toString('base64'),
    },
  })),
  { text: prompt },
];

const ai = new GoogleGenAI({ apiKey: key });
let img;
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const res = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: ar } },
    });
    img = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (img) break;
    throw new Error('resposta sem imagem');
  } catch (e) {
    // 504 DEADLINE_EXCEEDED intermitente é esperado — retry resolve (gotcha validado no spike)
    console.error(`tentativa ${attempt}/3 falhou: ${String(e).slice(0, 140)}`);
    if (attempt === 3) process.exit(3);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

const tmp = out + '.raw';
writeFileSync(tmp, Buffer.from(img.data, 'base64'));
// Pro devolve JPEG com extensão mentindo — sips garante PNG de verdade
execSync(`sips -s format png "${tmp}" --out "${out}" >/dev/null && rm "${tmp}"`);
console.log(`ok: ${out} (${model}, ${ar})`);

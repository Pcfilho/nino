# POC Foto → Cartoon do pet — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provar o loop tirar foto (VisionCamera) → API → cartoon "estilo Nino" do pet de volta, rodando num device, exercitando Claude (visão), Recraft (estilo) e Nano Banana Pro (retrato).

**Architecture:** Reusa o pipeline assíncrono já scaffoldado (spike S2): troca o `StubGenerator` pelo `PipelineGenerator` real (visão→schema → ref de estilo Recraft memoizada → retrato Nano Banana). O `enqueue` dispara o worker em background (fire-and-forget) no dev server; o client posta a foto e faz poll. Resultado volta como `data:image/png;base64` (sem storage). Tela de captura nova substitui o placeholder em `src/app/capture.tsx`.

**Tech Stack:** Expo 56 / RN 0.85 / React 19.2 (new arch) · Expo Router API routes (`web.output: server`) · `@anthropic-ai/sdk` (visão) · `@google/genai` (Nano Banana Pro `gemini-3-pro-image-preview`) · Recraft REST · `react-native-vision-camera` · `expo-file-system` (File API) · React Query · NativeWind · i18next · jest-expo.

## Global Constraints

- Estilo só via NativeWind (`className`) + `cn()`. Nada de StyleSheet salvo runtime/Reanimated.
- Todo texto via `t()` (i18next); chaves em `src/i18n/resources.ts` (blocos `pt` e `en`).
- `testID` kebab-case em todo elemento interativo.
- Analytics só via `track(event, props)` de `@/lib/analytics` (falha silenciosa).
- Cores só dos tokens (`src/constants/tokens.js`): classes `bg-background`, `text-foreground`, `text-muted-foreground`, `text-card`, `border-card`, `text-destructive`, etc.
- Alias `@/*` → `src/*`.
- **Segredos só no servidor** (`src/server/`), sem prefixo `EXPO_PUBLIC_`. Lidos via `serverEnv()`.
- Geração de imagem é **pipeline assíncrono** (job/fila), nunca request síncrono.
- Resultado da geração = **`data:image/png;base64,...`** (POC sem storage).
- **Model ids a confirmar em runtime:** Nano Banana Pro = `gemini-3-pro-image-preview`; Recraft = `recraftv3` com `style: 'digital_illustration'`. Se a API reclamar, ajustar conforme o erro.
- Toolchain: Node 24 LTS, pnpm. Testes: `npx jest <path>`. Tipos: `pnpm typecheck`. Lint: `pnpm lint`.

---

### Task 1: Lib do Recraft — imagem-âncora do "estilo Nino" (memoizada)

**Files:**
- Create: `src/server/lib/recraft.ts`
- Test: `src/server/lib/recraft.test.ts`

**Interfaces:**
- Consumes: `serverEnv` de `src/server/lib/env.ts` (`serverEnv(key: string): string`).
- Produces: `recraftStyleReference(): Promise<string>` (base64 sem prefixo data-url, memoizado) e `__resetRecraftCache(): void` (só p/ testes).

- [ ] **Step 1: Escrever o teste que falha**

```ts
// src/server/lib/recraft.test.ts
import { recraftStyleReference, __resetRecraftCache } from './recraft';

describe('recraftStyleReference', () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    __resetRecraftCache();
    process.env.RECRAFT_API_KEY = 'test-key';
  });
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('chama o endpoint do Recraft e devolve o b64_json', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ b64_json: 'BASE64DATA' }] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const out = await recraftStyleReference();

    expect(out).toBe('BASE64DATA');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://external.api.recraft.ai/v1/images/generations');
    expect(init.headers.Authorization).toBe('Bearer test-key');
    expect(JSON.parse(init.body).response_format).toBe('b64_json');
  });

  it('memoiza — a segunda chamada não refaz o fetch', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [{ b64_json: 'X' }] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await recraftStyleReference();
    await recraftStyleReference();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/server/lib/recraft.test.ts`
Expected: FAIL — `Cannot find module './recraft'`.

- [ ] **Step 3: Implementar o mínimo**

```ts
// src/server/lib/recraft.ts
import { serverEnv } from './env';

const ENDPOINT = 'https://external.api.recraft.ai/v1/images/generations';

// Prompt genérico que materializa o "estilo Nino" (Aconchego Morno) como imagem-âncora de estilo.
const STYLE_PROMPT =
  'A cute, cozy 2D cartoon illustration of a generic friendly house pet, soft pastel palette ' +
  '(cream #FBF7F2, peach #F5B895, mint #7FC8B8, sage #A8C3A0, graphite #3E3A36), ' +
  'clean rounded line work, big expressive eyes, soft long shadow, flat neutral background.';

let cached: Promise<string> | null = null;

/** Imagem-âncora do "estilo Nino" (base64 sem prefixo). Memoizada — custo do Recraft pago 1x. */
export function recraftStyleReference(): Promise<string> {
  if (!cached) cached = fetchStyleReference();
  return cached;
}

async function fetchStyleReference(): Promise<string> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serverEnv('RECRAFT_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt: STYLE_PROMPT,
      model: 'recraftv3',
      style: 'digital_illustration',
      size: '1024x1024',
      n: 1,
      response_format: 'b64_json',
    }),
  });
  if (!res.ok) throw new Error(`Recraft falhou (${res.status})`);
  const data = (await res.json()) as { data?: { b64_json?: string }[] };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error('Recraft não retornou imagem (b64_json ausente)');
  return b64;
}

/** Só para testes: limpa o memo entre casos. */
export function __resetRecraftCache(): void {
  cached = null;
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx jest src/server/lib/recraft.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add src/server/lib/recraft.ts src/server/lib/recraft.test.ts
git commit -m "feat(generation): lib do Recraft (ref de estilo Nino memoizada)"
```

---

### Task 2: Lib do Nano Banana Pro (Gemini 3 Pro Image)

**Files:**
- Create: `src/server/lib/gemini.ts`
- Test: `src/server/lib/gemini.test.ts`
- Modify: `package.json` (dependência `@google/genai`)

**Interfaces:**
- Consumes: `serverEnv` de `src/server/lib/env.ts`.
- Produces: `generatePortrait(input: PortraitInput): Promise<string>` (base64 png sem prefixo), `interface PortraitInput { photoBase64: string; styleRefBase64: string; prompt: string }`.

- [ ] **Step 1: Adicionar a dependência**

Run: `pnpm add @google/genai`
Expected: `@google/genai` aparece em `package.json` → `dependencies`.

- [ ] **Step 2: Escrever o teste que falha**

```ts
// src/server/lib/gemini.test.ts
const generateContentMock = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: { generateContent: generateContentMock },
  })),
}));

import { generatePortrait } from './gemini';

describe('generatePortrait', () => {
  beforeEach(() => {
    process.env.GOOGLE_API_KEY = 'test-key';
    generateContentMock.mockReset();
  });

  it('manda foto + style-ref + prompt e devolve a imagem (inlineData)', async () => {
    generateContentMock.mockResolvedValue({
      candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { data: 'PNG64' } }] } }],
    });

    const out = await generatePortrait({ photoBase64: 'PHOTO', styleRefBase64: 'STYLE', prompt: 'desenhe' });

    expect(out).toBe('PNG64');
    const arg = generateContentMock.mock.calls[0][0];
    expect(arg.model).toBe('gemini-3-pro-image-preview');
    expect(arg.contents[0].text).toBe('desenhe');
    expect(arg.contents[1].inlineData.data).toBe('PHOTO');
    expect(arg.contents[2].inlineData.data).toBe('STYLE');
    expect(arg.config.responseModalities).toEqual(['TEXT', 'IMAGE']);
  });

  it('lança se a resposta não tiver imagem', async () => {
    generateContentMock.mockResolvedValue({ candidates: [{ content: { parts: [{ text: 'só texto' }] } }] });
    await expect(
      generatePortrait({ photoBase64: 'a', styleRefBase64: 'b', prompt: 'c' }),
    ).rejects.toThrow('não retornou imagem');
  });
});
```

- [ ] **Step 3: Rodar o teste e confirmar que falha**

Run: `npx jest src/server/lib/gemini.test.ts`
Expected: FAIL — `Cannot find module './gemini'`.

- [ ] **Step 4: Implementar o mínimo**

```ts
// src/server/lib/gemini.ts
import { GoogleGenAI } from '@google/genai';

import { serverEnv } from './env';

const MODEL = 'gemini-3-pro-image-preview'; // Nano Banana Pro (confirmar id se a API reclamar)

let client: GoogleGenAI | null = null;
function genai(): GoogleGenAI {
  if (!client) client = new GoogleGenAI({ apiKey: serverEnv('GOOGLE_API_KEY') });
  return client;
}

export interface PortraitInput {
  photoBase64: string; // foto do pet, base64 sem prefixo data-url
  styleRefBase64: string; // imagem-âncora "estilo Nino" (Recraft), base64 sem prefixo
  prompt: string;
}

/** Gera o retrato cartoon (base64 png sem prefixo) via Nano Banana Pro. */
export async function generatePortrait({ photoBase64, styleRefBase64, prompt }: PortraitInput): Promise<string> {
  const response = await genai().models.generateContent({
    model: MODEL,
    contents: [
      { text: prompt },
      { inlineData: { mimeType: 'image/jpeg', data: photoBase64 } },
      { inlineData: { mimeType: 'image/png', data: styleRefBase64 } },
    ],
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { aspectRatio: '1:1' },
    },
  });

  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (part.inlineData?.data) return part.inlineData.data;
  }
  throw new Error('Nano Banana não retornou imagem');
}
```

- [ ] **Step 5: Rodar o teste e confirmar que passa**

Run: `npx jest src/server/lib/gemini.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 6: Commit**

```bash
git add src/server/lib/gemini.ts src/server/lib/gemini.test.ts package.json pnpm-lock.yaml
git commit -m "feat(generation): lib do Nano Banana Pro (Gemini 3 Pro Image)"
```

---

### Task 3: `PipelineGenerator` real — visão → Recraft → Nano Banana

**Files:**
- Modify: `src/server/modules/generation/generation.portrait.ts` (substituir o `renderPortrait` que dá `throw`)
- Test: `src/server/modules/generation/generation.portrait.test.ts`

**Interfaces:**
- Consumes: `extractPetSchema` (`generation.vision.ts`), `recraftStyleReference` (`../../lib/recraft`), `generatePortrait` (`../../lib/gemini`), tipos `GenerateRequest`/`GenerationResult`/`PetSchema` (`generation.schema.ts`).
- Produces: `class PipelineGenerator implements Generator` e `buildPortraitPrompt(schema: PetSchema): string`.

- [ ] **Step 1: Escrever o teste que falha**

```ts
// src/server/modules/generation/generation.portrait.test.ts
jest.mock('./generation.vision', () => ({ extractPetSchema: jest.fn() }));
jest.mock('../../lib/recraft', () => ({ recraftStyleReference: jest.fn() }));
jest.mock('../../lib/gemini', () => ({ generatePortrait: jest.fn() }));

import { PipelineGenerator, buildPortraitPrompt } from './generation.portrait';
import { extractPetSchema } from './generation.vision';
import { recraftStyleReference } from '../../lib/recraft';
import { generatePortrait } from '../../lib/gemini';
import type { PetSchema } from './generation.schema';

const schema: PetSchema = {
  species: 'cat',
  breedGuess: 'SRD',
  baseColor: 'cinza',
  pattern: 'tigrado',
  markings: [{ desc: 'mancha branca', location: 'peito' }],
  eyeColor: 'verde',
  earType: 'ereta',
  traits: [],
};

describe('buildPortraitPrompt', () => {
  it('injeta espécie, raça e marcas no prompt', () => {
    const p = buildPortraitPrompt(schema);
    expect(p).toContain('raça SRD');
    expect(p).toContain('mancha branca @ peito');
    expect(p).toContain('estilo Nino');
  });
});

describe('PipelineGenerator', () => {
  it('roda visão→recraft→nano banana e devolve data-url', async () => {
    (extractPetSchema as jest.Mock).mockResolvedValue(schema);
    (recraftStyleReference as jest.Mock).mockResolvedValue('STYLE64');
    (generatePortrait as jest.Mock).mockResolvedValue('PNG64');

    const out = await new PipelineGenerator().generate({ photo: 'data:image/jpeg;base64,ABC', style: 'pixar' });

    expect(out.portraitUrl).toBe('data:image/png;base64,PNG64');
    expect(out.schema).toEqual(schema);
    const callArg = (generatePortrait as jest.Mock).mock.calls[0][0];
    expect(callArg.photoBase64).toBe('ABC'); // strip do data-url
    expect(callArg.styleRefBase64).toBe('STYLE64');
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/server/modules/generation/generation.portrait.test.ts`
Expected: FAIL — `buildPortraitPrompt is not a function` / `renderPortrait` lança (S3 pendente).

- [ ] **Step 3: Substituir `generation.portrait.ts` pela implementação real**

```ts
// src/server/modules/generation/generation.portrait.ts
import type { Generator } from './generation.generator';
import type { GenerateRequest, GenerationResult, PetSchema } from './generation.schema';
import { extractPetSchema } from './generation.vision';
import { recraftStyleReference } from '../../lib/recraft';
import { generatePortrait } from '../../lib/gemini';

// Pipeline REAL do retrato (S3/M3): foto → visão→schema (Claude) → ref "estilo Nino" (Recraft)
// → retrato (Nano Banana Pro). Resultado como data-url (POC, sem storage).
export class PipelineGenerator implements Generator {
  async generate(req: GenerateRequest): Promise<GenerationResult> {
    const photoBase64 = stripDataUrl(req.photo);
    const schema = await extractPetSchema(photoBase64);
    const styleRefBase64 = await recraftStyleReference();
    const png64 = await generatePortrait({ photoBase64, styleRefBase64, prompt: buildPortraitPrompt(schema) });
    return { portraitUrl: `data:image/png;base64,${png64}`, schema };
  }
}

// A espinha dorsal da consistência: fixa estilo + enquadramento + guardrails; só a identidade
// do pet (do schema) varia. Ver docs/superpowers/specs/2026-06-18-poc-pet-cartoon-design.md §7.
export function buildPortraitPrompt(schema: PetSchema): string {
  const marks = schema.markings.map((m) => `${m.desc} @ ${m.location}`).join('; ') || 'sem marcas distintas';
  return [
    'Desenhe O PET DA IMAGEM 1 no ESTILO DA IMAGEM 2.',
    `Preserve fielmente: espécie ${schema.species}, raça ${schema.breedGuess}, cor base ${schema.baseColor},`,
    `padrão ${schema.pattern}, marcas (${marks}), olhos ${schema.eyeColor}, orelhas ${schema.earType}.`,
    'Enquadramento: busto 3/4, centralizado, olhando para a câmera, fundo neutro liso.',
    "Um único animal. Anatomia plausível, sem membros extras, sem texto ou marca d'água.",
    'NÃO fotorrealista — ilustração cartoon pastel "estilo Nino".',
  ].join(' ');
}

function stripDataUrl(photo: string): string {
  const m = /^data:[^;]+;base64,(.*)$/.exec(photo);
  return m ? m[1] : photo;
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx jest src/server/modules/generation/generation.portrait.test.ts`
Expected: PASS (2 testes).

- [ ] **Step 5: Commit**

```bash
git add src/server/modules/generation/generation.portrait.ts src/server/modules/generation/generation.portrait.test.ts
git commit -m "feat(generation): PipelineGenerator real (visão→Recraft→Nano Banana)"
```

---

### Task 4: Ligar o pipeline real + worker fire-and-forget + smoke test ponta-a-ponta no server

**Files:**
- Modify: `src/server/modules/generation/generation.service.ts`
- Test: `src/server/modules/generation/generation.service.test.ts`

**Interfaces:**
- Consumes: `PipelineGenerator` (`./generation.portrait`), `StubGenerator` (`./generation.generator`), `InMemoryJobStore` (`./generation.store`).
- Produces: `generationService` (instância default agora com `PipelineGenerator`); `createGenerationService` cujo `enqueue` dispara `processNext()` em background.

- [ ] **Step 1: Escrever o teste que falha (fire-and-forget drena o job)**

Adicionar este caso ao `generation.service.test.ts` (manter os existentes):

```ts
import { createGenerationService } from './generation.service';
import { StubGenerator } from './generation.generator';
import { InMemoryJobStore } from './generation.store';

it('enqueue dispara o worker em background (fire-and-forget)', async () => {
  const service = createGenerationService({ store: new InMemoryJobStore(), generator: new StubGenerator(0) });
  const job = await service.enqueue({ photo: 'x', style: 'pixar' });
  expect(job.status).toBe('queued');

  // deixa o microtask/loop drenar o worker disparado pelo enqueue
  await new Promise((r) => setTimeout(r, 20));

  const done = await service.get(job.id);
  expect(done?.status).toBe('done');
  expect(done?.result?.portraitUrl).toContain('stub://');
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx jest src/server/modules/generation/generation.service.test.ts`
Expected: FAIL — o job fica `queued` (hoje o `enqueue` não dispara o worker).

- [ ] **Step 3: Reescrever `generation.service.ts` (processNext nomeado + fire-and-forget + PipelineGenerator default)**

```ts
// src/server/modules/generation/generation.service.ts
import { type Generator } from './generation.generator';
import { PipelineGenerator } from './generation.portrait';
import type { GenerateRequest, GenerationJob } from './generation.schema';
import { InMemoryJobStore, type JobStore } from './generation.store';

let counter = 0;
function newId(): string {
  return `job_${Date.now().toString(36)}_${(counter++).toString(36)}`;
}

export function createGenerationService(deps: { store: JobStore; generator: Generator }) {
  const { store, generator } = deps;

  // Worker: drena 1 job da fila. Em produção roda FORA do request (cron / QStash / edge fn).
  async function processNext(): Promise<GenerationJob | null> {
    const job = await store.takeNextQueued();
    if (!job) return null;
    try {
      const result = await generator.generate(job.request);
      return store.update(job.id, { status: 'done', result });
    } catch (e) {
      return store.update(job.id, { status: 'failed', error: e instanceof Error ? e.message : String(e) });
    }
  }

  return {
    // Enfileira e RETORNA NA HORA. POC: dispara o worker em background (fire-and-forget) — no
    // dev server (Node) ele roda após a resposta. Em produção isto vira fila/cron, nunca depende
    // do request original.
    async enqueue(request: GenerateRequest): Promise<GenerationJob> {
      const now = Date.now();
      const job: GenerationJob = { id: newId(), status: 'queued', request, createdAt: now, updatedAt: now };
      await store.create(job);
      void processNext();
      return job;
    },

    async get(id: string): Promise<GenerationJob | null> {
      return store.get(id);
    },

    processNext,
  };
}

export type GenerationService = ReturnType<typeof createGenerationService>;

// Instância default: store em memória + pipeline REAL. Para o MVP, trocar o store por Supabase
// (durável) e o trigger por fila/cron. Ver docs/spikes S2/S3 e o spec da POC.
export const generationService = createGenerationService({
  store: new InMemoryJobStore(),
  generator: new PipelineGenerator(),
});
```

- [ ] **Step 4: Rodar a suíte do módulo e confirmar verde**

Run: `npx jest src/server/modules/generation`
Expected: PASS (todos os casos, incluindo o fire-and-forget).

- [ ] **Step 5: Typecheck + commit**

```bash
pnpm typecheck
git add src/server/modules/generation/generation.service.ts src/server/modules/generation/generation.service.test.ts
git commit -m "feat(generation): liga PipelineGenerator + worker fire-and-forget"
```

- [ ] **Step 6: SMOKE TEST ponta-a-ponta no server (gate de viabilidade S3/S5 — antes de mexer no app)**

Este passo prova Claude + Recraft + Nano Banana de verdade, sem câmera/app. Precisa das 3 chaves no `.env` e de uma **foto de pet** em `./pet.jpg`.

1. Subir o dev server (serve as API routes):

```bash
pnpm dev
```

2. Em outro terminal, postar a foto e pegar o `jobId` (ajuste a base URL para a que o `expo start` imprime — tipicamente `http://localhost:8081`):

```bash
PHOTO=$(base64 -i ./pet.jpg | tr -d '\n')
curl -s -X POST http://localhost:8081/api/generation \
  -H 'Content-Type: application/json' \
  -d "{\"photo\":\"data:image/jpeg;base64,$PHOTO\",\"style\":\"pixar\"}"
# → {"jobId":"job_xxx","status":"queued"}
```

3. Pollar até `status:"done"` e salvar o cartoon em `out.png`:

```bash
curl -s "http://localhost:8081/api/generation?id=job_xxx" | tee /tmp/job.json
# repetir até "status":"done"; então decodificar o data-url:
node -e "const j=require('/tmp/job.json');const b=j.result.portraitUrl.split(',')[1];require('fs').writeFileSync('out.png',Buffer.from(b,'base64'));console.log('salvo out.png');"
open out.png
```

Expected: `out.png` é um cartoon do pet da foto. **Julgar à mão:** likeness preservada? estilo consistente? Rodar com 2–3 pets diferentes pra ver consistência. Se o Nano Banana ignorar a ref de estilo, registrar no spec o fallback (passe de stylize no Recraft). Se um model id reclamar, ajustar `MODEL` (gemini) ou `model` (recraft) e repetir.

> Não há commit neste step — é verificação manual. Só seguir pra Task 5 com `out.png` aprovado.

---

### Task 5: Instalar VisionCamera + config nativa + dev build sobe

**Files:**
- Modify: `package.json` (dependência `react-native-vision-camera`)
- Modify: `app.json` (plugin + permissões)

**Interfaces:**
- Produces: dev build que compila com VisionCamera no RN 0.85; nenhum símbolo novo de código (só nativo + config).

- [ ] **Step 1: Instalar a lib (versão estável v4)**

Run: `pnpm add react-native-vision-camera@4.7.2`
Expected: entra em `dependencies`.

- [ ] **Step 2: Registrar o plugin e as permissões no `app.json`**

No array `expo.plugins` (depois de `"expo-dev-client"`), adicionar:

```json
[
  "react-native-vision-camera",
  {
    "cameraPermissionText": "O Nino precisa da câmera para fotografar seu pet."
  }
]
```

Garantir `expo.ios.infoPlist.NSCameraUsageDescription` e `expo.android.permissions` (o plugin já injeta; deixar explícito não atrapalha):

```json
"ios": { "infoPlist": { "NSCameraUsageDescription": "O Nino precisa da câmera para fotografar seu pet." } },
"android": { "permissions": ["android.permission.CAMERA"] }
```

- [ ] **Step 3: Gerar o projeto nativo e subir o dev build**

```bash
pnpm expo prebuild --clean
npx expo run:ios --device     # device físico (simulador iOS tem câmera fake)
# ou: npx expo run:android    # emulador tem câmera virtual
```

Expected: o app compila e abre no device com a tela inicial existente. (Se o build quebrar com v4 no RN 0.85 — incompatibilidade nativa — cair pro Nitro: `pnpm add react-native-vision-camera@latest react-native-nitro-modules` e usar a API v5 no Task 6, ver "Fallback v5" lá.)

- [ ] **Step 4: Commit**

```bash
git add package.json pnpm-lock.yaml app.json
git commit -m "chore(capture): instala react-native-vision-camera + config nativa"
```

---

### Task 6: Tela de captura (VisionCamera) + hook POST/poll + rota + i18n + e2e no device

**Files:**
- Create: `src/screens/Capture/hooks/useGenerateCartoon.ts`
- Create: `src/screens/Capture/components/CameraOverlay.tsx`
- Create: `src/screens/Capture/index.tsx`
- Modify: `src/app/capture.tsx` (renderizar a tela)
- Modify: `src/i18n/resources.ts` (chaves `capture.*` em `pt` e `en`)

**Interfaces:**
- Consumes: `track` (`@/lib/analytics`), `Button`/`Card`/`Text` (`@/components/ui`), `POST /api/generation` + `GET /api/generation?id=` (já existem), `react-native-vision-camera`, `expo-file-system` (`File`), `expo-image` (`Image`).
- Produces: `useGenerateCartoon()` → `{ generate, reset, isUploading, isPolling, portraitUrl, error, done }`; `CameraOverlay`; `CaptureScreen`.

- [ ] **Step 1: Hook `useGenerateCartoon` (POST + poll via React Query)**

```ts
// src/screens/Capture/hooks/useGenerateCartoon.ts
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';

import { track } from '@/lib/analytics';

const ORIGIN = process.env.EXPO_PUBLIC_API_ORIGIN ?? '';

interface JobResponse {
  id: string;
  status: 'queued' | 'processing' | 'done' | 'failed';
  result?: { portraitUrl: string };
  error?: string;
}

export function useGenerateCartoon() {
  const [jobId, setJobId] = useState<string | null>(null);

  const start = useMutation({
    mutationFn: async (photoDataUrl: string) => {
      track('cartoon_capture', {});
      const res = await fetch(`${ORIGIN}/api/generation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo: photoDataUrl, style: 'pixar' }),
      });
      if (!res.ok) throw new Error(`geração falhou (${res.status})`);
      return (await res.json()) as { jobId: string };
    },
    onSuccess: ({ jobId }) => setJobId(jobId),
  });

  const job = useQuery({
    queryKey: ['generation', jobId],
    enabled: jobId != null,
    refetchInterval: (q) => {
      const s = (q.state.data as JobResponse | undefined)?.status;
      return s === 'done' || s === 'failed' ? false : 1500;
    },
    queryFn: async (): Promise<JobResponse> => {
      const res = await fetch(`${ORIGIN}/api/generation?id=${jobId}`);
      return (await res.json()) as JobResponse;
    },
  });

  const status = job.data?.status;
  const portraitUrl = job.data?.result?.portraitUrl ?? null;

  return {
    generate: (photoDataUrl: string) => start.mutate(photoDataUrl),
    reset: () => setJobId(null),
    isUploading: start.isPending,
    isPolling: jobId != null && status !== 'done' && status !== 'failed',
    portraitUrl,
    error: start.error?.message ?? (status === 'failed' ? (job.data?.error ?? 'falhou') : null),
    done: status === 'done',
  };
}
```

- [ ] **Step 2: Overlay de moldura**

```tsx
// src/screens/Capture/components/CameraOverlay.tsx
import { View } from 'react-native';

import { Text } from '@/components/ui';

export function CameraOverlay({ hint }: { hint: string }) {
  return (
    <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
      <View className="h-72 w-72 rounded-full border-2 border-card/80" />
      <Text className="mt-4 text-card">{hint}</Text>
    </View>
  );
}
```

- [ ] **Step 3: Tela de captura (estados: permissão → câmera → gerando → resultado/erro)**

```tsx
// src/screens/Capture/index.tsx
import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Text } from '@/components/ui';
import { track } from '@/lib/analytics';

import { CameraOverlay } from './components/CameraOverlay';
import { useGenerateCartoon } from './hooks/useGenerateCartoon';

function Centered({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView className="flex-1 items-center justify-center gap-4 bg-background px-6" testID="capture-screen">
      {children}
    </SafeAreaView>
  );
}

export function CaptureScreen() {
  const { t } = useTranslation();
  const camera = useRef<Camera>(null);
  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const { generate, reset, isUploading, isPolling, portraitUrl, error, done } = useGenerateCartoon();

  useEffect(() => {
    if (done) track('cartoon_result', {});
    else if (error) track('cartoon_error', { error });
  }, [done, error]);

  if (!hasPermission) {
    return (
      <Centered>
        <Text className="text-center text-foreground">{t('capture.permission')}</Text>
        <Button title={t('capture.grant')} onPress={requestPermission} testID="capture-grant" />
      </Centered>
    );
  }
  if (device == null) {
    return (
      <Centered>
        <Text className="text-foreground">{t('capture.noCamera')}</Text>
      </Centered>
    );
  }
  if (done && portraitUrl) {
    return (
      <Centered>
        <Image
          source={{ uri: portraitUrl }}
          style={{ width: 300, height: 300, borderRadius: 22 }}
          contentFit="cover"
          testID="capture-result"
        />
        <Button title={t('capture.again')} onPress={reset} testID="capture-again" />
      </Centered>
    );
  }
  if (error) {
    return (
      <Centered>
        <Text className="text-foreground">{t('capture.error')}</Text>
        <Text className="text-center text-destructive">{error}</Text>
        <Button title={t('capture.again')} onPress={reset} testID="capture-retry" />
      </Centered>
    );
  }
  if (isUploading || isPolling) {
    return (
      <Centered>
        <ActivityIndicator />
        <Text className="text-foreground">{t('capture.generating')}</Text>
      </Centered>
    );
  }

  const onShoot = async () => {
    if (camera.current == null) return;
    const photo = await camera.current.takePhoto();
    const base64 = await new File(`file://${photo.path}`).base64();
    generate(`data:image/jpeg;base64,${base64}`);
  };

  return (
    <View className="flex-1 bg-background" testID="capture-screen">
      <Camera ref={camera} style={{ flex: 1 }} device={device} isActive photo />
      <CameraOverlay hint={t('capture.frameHint')} />
      <View className="absolute bottom-10 w-full items-center">
        <Button title={t('capture.shoot')} onPress={onShoot} testID="capture-shoot" />
      </View>
    </View>
  );
}
```

> **Fallback v5 (só se o Task 5 caiu pro Nitro):** trocar a captura por photo output —
> `import { Camera, useCameraDevice, useCameraPermission, usePhotoOutput } from 'react-native-vision-camera'`;
> `const photoOutput = usePhotoOutput()`; no `<Camera ... outputs={[photoOutput]} />` (sem `photo`);
> e `const { filePath } = await photoOutput.capturePhotoToFile({}, {})` → `new File('file://' + filePath).base64()`.

- [ ] **Step 4: Ligar a rota**

```tsx
// src/app/capture.tsx
import { CaptureScreen } from '@/screens/Capture';

export default function CaptureRoute() {
  return <CaptureScreen />;
}
```

- [ ] **Step 5: Chaves de i18n**

Substituir o objeto `capture` em **ambos** os blocos de `src/i18n/resources.ts`.

`pt.translation.capture`:
```ts
capture: {
  title: 'Captura',
  permission: 'Precisamos da câmera para fotografar seu pet.',
  grant: 'Permitir câmera',
  noCamera: 'Nenhuma câmera disponível.',
  frameHint: 'Encaixe o focinho aqui',
  shoot: 'Fotografar',
  generating: 'Gerando o cartoon do seu pet…',
  error: 'Não rolou desta vez.',
  again: 'Tentar de novo',
},
```

`en.translation.capture`:
```ts
capture: {
  title: 'Capture',
  permission: 'We need the camera to take a photo of your pet.',
  grant: 'Allow camera',
  noCamera: 'No camera available.',
  frameHint: 'Fit the snout here',
  shoot: 'Take photo',
  generating: 'Generating your pet cartoon…',
  error: "That didn't work this time.",
  again: 'Try again',
},
```

- [ ] **Step 6: Typecheck + lint**

Run: `pnpm typecheck && pnpm lint`
Expected: sem erros.

- [ ] **Step 7: Commit**

```bash
git add src/screens/Capture src/app/capture.tsx src/i18n/resources.ts
git commit -m "feat(capture): tela VisionCamera → /api/generation → cartoon (POC)"
```

- [ ] **Step 8: E2E manual no device (o teste de verdade da POC)**

Com `pnpm dev` rodando e o dev build no device:
1. Abrir a rota `/capture`.
2. Conceder permissão de câmera.
3. Fotografar um pet (a moldura ajuda o enquadramento).
4. Ver o estado "gerando…" e, em ~10–30s, o cartoon aparecer.
5. "Tentar de novo" reinicia o fluxo.

Expected: cartoon do pet renderiza. Validar likeness + consistência com 2–3 pets. Conferir os eventos `cartoon_capture` / `cartoon_result` no PostHog.

> **Atenção à origem da API no device:** `EXPO_PUBLIC_API_ORIGIN` precisa apontar pro dev server acessível pelo device (IP da máquina na LAN, não `localhost`). Ajustar no `.env` se o POST falhar com erro de rede.

---

## Notas de execução

- **Ordem:** Tasks 1–4 são server puro (testáveis com `jest`, sem device) e culminam no smoke test por curl (gate de viabilidade S3/S5). Só depois Tasks 5–6 tocam o nativo/app. Dá pra parar após o Task 4 já tendo respondido "é viável?".
- **Custo real** roda a partir do Task 4 Step 6 (Recraft 1x + Claude + Nano Banana ~US$0,13/foto). Antes disso tudo é mock.
- **Riscos vivos:** model id do Nano Banana / Recraft (ajustar conforme erro da API); build do VisionCamera v4 no RN 0.85 (fallback v5 documentado).

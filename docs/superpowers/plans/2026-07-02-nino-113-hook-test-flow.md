# #113 · Fluxo herói ponta-a-ponta — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tester sobe foto → app gera o cartoon herói (pipeline existente) → mostra o resultado → tester avalia ("Parece o {nome}?" Legal/Ruim + tags) → foto de entrada + output vão pro bucket e o rating pro Postgres, chaveados por `anon_session_id`.

**Architecture:** Estende o módulo `generation` (apps/api) existente com (a) uma **StoragePort** (padrão do `GeneratorPort`) que sobe bytes pro bucket e devolve URL, (b) uma **tabela `generation_ratings`** nova. No mobile, a `capture.tsx` DEV vira o fluxo de 3 estados (upload → processando → resultado) + UI de rating. Contratos novos (`PetExpression`, rating) no `@nino/shared`.

**Tech Stack:** NestJS (ports via Symbol DI), Drizzle (Postgres, drizzle-kit), Zod4 + nestjs-zod, Jest (api + mobile), Expo Router + NativeWind + react-i18next, PostHog (`track()`).

## Global Constraints

- Monorepo: `apps/*` nunca importa `apps/*`; ambos importam `packages/shared` (consumido via `dist`). — CLAUDE.md
- Mobile: estilo só NativeWind `className` + `cn()`; texto só via `t()` (chaves em `src/i18n/resources.ts`); `testID` kebab-case; analytics só via `track()`; cores só de tokens. — CLAUDE.md regras 1–5
- Segredos server-only (nunca `EXPO_PUBLIC_`). — CLAUDE.md regra 7
- Ports: boundary externo atrás de port + Symbol (ADR 0006), adapter fake pra teste (padrão `StubGenerator`).
- IDs via `genId()` (uuidv7) do `@nino/shared`.
- Persistência: imagem → bucket (URL no Postgres, **não** base64 em coluna); rating → Postgres FK ao job; join key = `anon_session_id`.
- `PetExpression` estados iniciais (M24 / ADR 0001): `heroi`, `feliz`, `soninho`, `celebracao`, `atento`. #113 usa só `heroi`; os outros existem no enum pro #114.
- Rating tags (fixas): `cor-errada`, `focinho-diferente`, `raca-errada`, `uncanny`, `feio`.

---

## File Structure

**`packages/shared/src/contracts/`**
- Modify `generation.ts` — adiciona `petExpressionSchema`/`PetExpression` + contratos de rating (`ratingVerdict`, `ratingTag`, `submitRatingSchema`, `RatingView`). Reexportado pelo `index.ts` (barrel já existe).

**`apps/api/src/`**
- Create `modules/generation/storage.port.ts` — `StoragePort` + `Symbol('STORAGE')` + `InMemoryStorage` (teste/dev).
- Create `db/schema/generation-ratings.ts` — tabela `generation_ratings`.
- Modify `db/schema/index.ts` — exporta o schema novo (barrel do drizzle.config).
- Modify `modules/generation/generation.service.ts` — sobe input+output pro storage; `result.portraitUrl` = URL do bucket.
- Modify `modules/generation/generation.module.ts` — provê `STORAGE`.
- Create `modules/generation/rating.repository.ts` + `rating.service.ts` — persistência do rating.
- Modify `modules/generation/generation.controller.ts` — `POST /generation/:id/rating`.
- Modify `config/env.ts` — env `GCS_BUCKET` + `STORAGE_EMULATOR_HOST` (ler o arquivo no início; seguir o padrão Zod existente).
- Create migration via `pnpm api db:generate` (drizzle-kit gera o SQL do diff).

**`apps/mobile/src/`**
- Modify `hooks/useGeneration.ts` — expõe `jobId` (pro rating) e mantém `status`/`portraitUrl`.
- Create `hooks/useRating.ts` — `POST /generation/:id/rating`.
- Modify `app/capture.tsx` — 3 estados (upload → processando → resultado) + UI de rating.
- Modify `src/i18n/resources.ts` — chaves novas.

---

## Phase 1 — Backend (apps/api + shared) · alvo de hoje, testável via Jest

### Task 1: Contratos `PetExpression` + rating no `@nino/shared`

**Files:**
- Modify: `packages/shared/src/contracts/generation.ts`
- Test: `packages/shared/src/contracts/generation.test.ts` (criar se não existir)

**Interfaces produzidas:**
- `petExpressionSchema` (`z.enum`), `PetExpression`
- `ratingVerdictSchema` (`'legal'|'ruim'`), `ratingTagSchema` (5 tags), `submitRatingSchema`, `SubmitRating`, `ratingViewSchema`, `RatingView`

- [ ] **Step 1: Write the failing test**

```ts
// packages/shared/src/contracts/generation.test.ts
import { describe, expect, it } from '@jest/globals';
import { petExpressionSchema, submitRatingSchema } from './generation';

describe('generation contracts', () => {
  it('PetExpression aceita heroi + estados M24', () => {
    expect(petExpressionSchema.parse('heroi')).toBe('heroi');
    expect(petExpressionSchema.options).toEqual(['heroi', 'feliz', 'soninho', 'celebracao', 'atento']);
  });

  it('submitRating exige expressão + veredito, tags default []', () => {
    const r = submitRatingSchema.parse({ expression: 'heroi', verdict: 'legal' });
    expect(r.tags).toEqual([]);
    expect(() => submitRatingSchema.parse({ expression: 'heroi', verdict: 'otimo' })).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails** — `pnpm --filter @nino/shared test -- generation.test` → FAIL (`petExpressionSchema` undefined).

- [ ] **Step 3: Implement** (append em `generation.ts`)

```ts
export const PET_EXPRESSIONS = ['heroi', 'feliz', 'soninho', 'celebracao', 'atento'] as const;
export const petExpressionSchema = z.enum(PET_EXPRESSIONS);
export type PetExpression = z.infer<typeof petExpressionSchema>;

export const RATING_TAGS = ['cor-errada', 'focinho-diferente', 'raca-errada', 'uncanny', 'feio'] as const;
export const ratingTagSchema = z.enum(RATING_TAGS);
export const ratingVerdictSchema = z.enum(['legal', 'ruim']);

export const submitRatingSchema = z.object({
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema).default([]),
  note: z.string().max(500).optional(),
  anonSessionId: z.string().min(1).optional(),
});
export type SubmitRating = z.infer<typeof submitRatingSchema>;

export const ratingViewSchema = z.object({
  id: z.uuid(),
  jobId: z.uuid(),
  expression: petExpressionSchema,
  verdict: ratingVerdictSchema,
  tags: z.array(ratingTagSchema),
});
export type RatingView = z.infer<typeof ratingViewSchema>;
```

- [ ] **Step 4: Run test to verify it passes** — `pnpm --filter @nino/shared test -- generation.test` → PASS.

- [ ] **Step 5: Build shared + commit** — `pnpm --filter @nino/shared build` (Nest/Metro consomem o `dist`); depois:

```bash
git add packages/shared/src/contracts/generation.ts packages/shared/src/contracts/generation.test.ts packages/shared/dist
git commit -m "feat(shared): PetExpression enum + contratos de rating (#113)"
```

### Task 2: Tabela `generation_ratings` + migration

**Files:**
- Create: `apps/api/src/db/schema/generation-ratings.ts`
- Modify: `apps/api/src/db/schema/index.ts`
- Create: `apps/api/drizzle/0002_*.sql` (gerado)

**Interfaces produzidas:** `generationRatings`, `GenerationRatingRow`, `NewGenerationRating`.

- [ ] **Step 1: Schema** (segue o padrão de `generation-jobs.ts`)

```ts
// apps/api/src/db/schema/generation-ratings.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { generationJobs } from './generation-jobs';

// Avaliação por imagem do teste (#113). Uma linha por (job, expressão) avaliada pelo tester.
export const generationRatings = pgTable(
  'generation_ratings',
  {
    id: uuid('id').primaryKey(),
    jobId: uuid('job_id').notNull().references(() => generationJobs.id),
    expression: text('expression').notNull(), // PetExpression
    verdict: text('verdict').notNull(), // legal|ruim
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    note: text('note'),
    anonSessionId: text('anon_session_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('generation_ratings_job_idx').on(t.jobId)],
);

export type GenerationRatingRow = typeof generationRatings.$inferSelect;
export type NewGenerationRating = typeof generationRatings.$inferInsert;
```

- [ ] **Step 2: Exportar no barrel** — em `apps/api/src/db/schema/index.ts` adicionar `export * from './generation-ratings';`.

- [ ] **Step 3: Gerar migration** — `pnpm api db:generate` → cria `drizzle/0002_*.sql`. Conferir que criou `generation_ratings` + FK.

- [ ] **Step 4: Aplicar + verificar** — `docker compose up -d` (se preciso) → `pnpm api db:migrate` → sem erro; tabela existe.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/db/schema/generation-ratings.ts apps/api/src/db/schema/index.ts apps/api/drizzle
git commit -m "feat(api): tabela generation_ratings + migration (#113)"
```

### Task 3: `StoragePort` + `InMemoryStorage`

**Files:**
- Create: `apps/api/src/modules/generation/storage.port.ts`
- Test: `apps/api/src/modules/generation/storage.port.spec.ts`

**Interfaces produzidas:**
- `StoragePort { put(key: string, bytes: Buffer, contentType: string): Promise<string /* url */> }`
- `STORAGE` (Symbol), `InMemoryStorage`, `dataUrlToBytes(dataUrl): { bytes: Buffer; contentType: string }`

- [ ] **Step 1: Write the failing test**

```ts
// storage.port.spec.ts
import { InMemoryStorage, dataUrlToBytes } from './storage.port';

describe('storage', () => {
  it('put devolve url determinística por key', async () => {
    const s = new InMemoryStorage('http://bucket.local');
    const url = await s.put('jobs/x/heroi.png', Buffer.from('AAA'), 'image/png');
    expect(url).toBe('http://bucket.local/jobs/x/heroi.png');
    expect(s.get('jobs/x/heroi.png')?.contentType).toBe('image/png');
  });

  it('dataUrlToBytes decodifica data-url base64', () => {
    const { bytes, contentType } = dataUrlToBytes('data:image/png;base64,QUFB');
    expect(bytes.toString()).toBe('AAA');
    expect(contentType).toBe('image/png');
  });
});
```

- [ ] **Step 2: Run** — `pnpm api test -- storage.port` → FAIL.

- [ ] **Step 3: Implement**

```ts
// storage.port.ts
export interface StoragePort {
  put(key: string, bytes: Buffer, contentType: string): Promise<string>;
}
export const STORAGE = Symbol('STORAGE');

export function dataUrlToBytes(dataUrl: string): { bytes: Buffer; contentType: string } {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error('data-url inválida');
  return { bytes: Buffer.from(m[2], 'base64'), contentType: m[1] };
}

// Adapter de teste/dev (sem rede). FakeGcs/Gcs reais entram depois via env.
export class InMemoryStorage implements StoragePort {
  private objs = new Map<string, { bytes: Buffer; contentType: string }>();
  constructor(private readonly baseUrl: string) {}
  async put(key: string, bytes: Buffer, contentType: string): Promise<string> {
    this.objs.set(key, { bytes, contentType });
    return `${this.baseUrl}/${key}`;
  }
  get(key: string) {
    return this.objs.get(key);
  }
}
```

- [ ] **Step 4: Run** — `pnpm api test -- storage.port` → PASS.

- [ ] **Step 5: Commit** — `git add apps/api/src/modules/generation/storage.port.*` → `git commit -m "feat(api): StoragePort + InMemoryStorage (#113)"`.

### Task 4: Service sobe input+output pro storage

**Files:**
- Modify: `apps/api/src/modules/generation/generation.service.ts`
- Modify: `apps/api/src/modules/generation/generation.module.ts`
- Modify: `apps/api/src/modules/generation/generation.service.spec.ts`

**Interfaces consumidas:** `StoragePort`/`STORAGE`, `dataUrlToBytes` (Task 3); `genId`.

- [ ] **Step 1: Estender o teste existente** — no `generation.service.spec.ts`, no setup do módulo/serviço, injetar um `InMemoryStorage` e assertar que após `processNext`, `result.portraitUrl` é uma **URL do bucket** (começa com o baseUrl), não `stub://`/data-url.

```ts
// dentro do describe existente, novo it:
it('persiste output no storage e guarda a URL', async () => {
  const storage = new InMemoryStorage('http://bucket.local');
  // generator devolve data-url; service deve subir e reescrever a URL
  const generator = { generate: jest.fn().mockResolvedValue({ portraitUrl: 'data:image/png;base64,QUFB' }) };
  const service = new GenerationService(repo, generator, queue, storage); // nova dep no construtor
  const job = await service.enqueue({ photo: 'data:image/jpeg;base64,QUFB', style: 'pixar' });
  await service.processNext();
  const done = await service.get(job.id);
  expect(done?.result?.portraitUrl).toMatch(/^http:\/\/bucket\.local\/jobs\//);
});
```

- [ ] **Step 2: Run** — `pnpm api test -- generation.service` → FAIL (construtor sem storage).

- [ ] **Step 3: Implement** — adicionar `@Inject(STORAGE) storage: StoragePort` ao construtor. No `enqueue`: subir o input (`dataUrlToBytes(input.photo)` → `storage.put('jobs/{id}/input', ...)`) e guardar a URL em `inputPhotoRef`. No `processNext`: após `generator.generate`, se `result.portraitUrl` é data-url, `dataUrlToBytes` → `storage.put('jobs/{job.id}/heroi.png', ...)` → reescrever `result.portraitUrl` com a URL antes do `repo.update`.

```ts
// enqueue (trecho): sobe input antes do create
const input0 = dataUrlToBytes(input.photo);
const inputUrl = await this.storage.put(`jobs/${id}/input`, input0.bytes, input0.contentType);
await this.repo.create({ /* ... */, inputPhotoRef: inputUrl /* era input.photo */ });

// processNext (trecho): sobe output
const result = await this.generator.generate({ photo: job.inputPhotoRef, style: job.style });
let portraitUrl = result.portraitUrl;
if (portraitUrl.startsWith('data:')) {
  const out = dataUrlToBytes(portraitUrl);
  portraitUrl = await this.storage.put(`jobs/${job.id}/heroi.png`, out.bytes, out.contentType);
}
return this.repo.update(job.id, { status: 'done', result: { ...result, portraitUrl } });
```

> Nota: `job.inputPhotoRef` agora é uma URL do bucket, não data-url — o generator (pipeline real) precisa buscar os bytes por URL. Se o `PipelineGenerator` espera data-url, tratar como sub-tarefa de #114/integração; pro **stub** e pros testes de #113 isso não bloqueia.

- [ ] **Step 4: Provê `STORAGE` no módulo** — em `generation.module.ts`, `{ provide: STORAGE, useFactory: () => new InMemoryStorage(process.env.STORAGE_EMULATOR_HOST ?? 'http://localhost:4443') }` (o adapter fake-gcs real substitui depois; InMemory destrava o teste hoje).

- [ ] **Step 5: Run + commit** — `pnpm api test -- generation.service` → PASS → `git commit -m "feat(api): persiste input/output da geração no storage (#113)"`.

### Task 5: Endpoint `POST /generation/:id/rating`

**Files:**
- Create: `apps/api/src/modules/generation/rating.repository.ts`
- Create: `apps/api/src/modules/generation/rating.service.ts`
- Modify: `apps/api/src/modules/generation/generation.controller.ts`
- Modify: `apps/api/src/modules/generation/generation.module.ts`
- Test: `apps/api/src/modules/generation/rating.service.spec.ts`

**Interfaces consumidas:** `submitRatingSchema`/`SubmitRating`, `genId`, `generationRatings`.

- [ ] **Step 1: Write the failing test** (rating.service.spec.ts) — `submit(jobId, dto)` insere linha e devolve `RatingView` com `id`/`jobId`/`verdict`.

```ts
it('grava rating do job', async () => {
  const repo = { create: jest.fn(), listByJob: jest.fn() } as unknown as RatingRepository;
  const service = new RatingService(repo);
  const view = await service.submit('job-1', { expression: 'heroi', verdict: 'legal', tags: [] });
  expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ jobId: 'job-1', verdict: 'legal' }));
  expect(view.verdict).toBe('legal');
});
```

- [ ] **Step 2: Run** — `pnpm api test -- rating.service` → FAIL.

- [ ] **Step 3: Implement** — `RatingRepository` (insert em `generationRatings`, padrão do `GenerationRepository`), `RatingService.submit(jobId, dto)` (`genId()`, monta `NewGenerationRating`, `repo.create`, devolve `RatingView`).

- [ ] **Step 4: Controller** — no `GenerationController`, `@Post(':id/rating') @HttpCode(201)` com `class SubmitRatingDto extends createZodDto(submitRatingSchema) {}` → `this.ratingService.submit(id, submitRatingSchema.parse(dto))`. Registrar `RatingService`/`RatingRepository` no `generation.module.ts`.

- [ ] **Step 5: Run + commit** — `pnpm api test` (suite toda verde) → `git commit -m "feat(api): POST /generation/:id/rating (#113)"`.

**Checkpoint Phase 1:** `pnpm api test` + `pnpm typecheck` verdes; `POST /generation` sobe input+output pro storage; `POST /generation/:id/rating` grava. Demoável via `curl`/e2e sem UI.

---

## Phase 2 — Mobile (apps/mobile) · fluxo de 3 estados + rating

### Task 6: `useGeneration` expõe `jobId` + estados de tela

**Files:**
- Modify: `apps/mobile/src/hooks/useGeneration.ts`
- Test: `apps/mobile/src/hooks/useGeneration.test.ts` (criar; mockar `fetch`)

- [ ] **Step 1: Test** — mock `fetch` (enqueue → poll `done`); assertar que o hook expõe `jobId` além de `status`/`portraitUrl`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** — adicionar `const [jobId, setJobId] = useState<string | null>(null)`; `setJobId(jobId)` após enqueue; retornar `jobId`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(mobile): useGeneration expõe jobId (#113)"`.

### Task 7: `capture.tsx` → 3 estados + UI de rating

**Files:**
- Modify: `apps/mobile/src/app/capture.tsx`
- Create: `apps/mobile/src/hooks/useRating.ts`
- Modify: `apps/mobile/src/i18n/resources.ts`

- [ ] **Step 1:** `useRating.ts` — `submit(jobId, { expression, verdict, tags, note })` → `POST ${ORIGIN}/generation/${jobId}/rating` (mesmo `ORIGIN`/padrão do `useGeneration`).
- [ ] **Step 2:** `capture.tsx` — renderizar por estado: **idle/upload** (botão enviar foto — DEV usa `DEV_PET_DATA_URL` por ora, Vision Camera é #114+/M2), **processando** (`ActivityIndicator` quando `busy`), **resultado** (`Image` do `portraitUrl` + bloco de rating). Bloco de rating: pergunta `t('rating.parece', { nome })`, dois botões `Legal`/`Ruim` (`testID` `rating-legal`/`rating-ruim`), chips de tags (`RATING_TAGS` via `t()`), submit → `useRating`. Só NativeWind `className`, texto via `t()`, cores de tokens.
- [ ] **Step 3:** chaves i18n novas em `resources.ts` (`rating.parece`, `rating.legal`, `rating.ruim`, `rating.tag.*`, `rating.enviado`).
- [ ] **Step 4:** Rodar app no dev client (`pnpm mobile dev`) — provar o fluxo: enviar foto → processando → resultado → avaliar → confirmação. (Verificação manual via argent/simulador.)
- [ ] **Step 5: Commit** — `git commit -m "feat(mobile): fluxo upload→processando→resultado + rating (#113)"`.

### Task 8: Funil PostHog (mínimo)

**Files:**
- Modify: `apps/mobile/src/app/capture.tsx`

- [ ] **Step 1:** `track()` nos pontos: `photo_uploaded`, `generation_started`, `generation_completed`/`generation_failed`, `rating_submitted` (props: `{ verdict, tags }`). (Instrumentação completa de custo/latência = #115, server-side.)
- [ ] **Step 2:** Rodar app; conferir eventos no console/PostHog dev.
- [ ] **Step 3: Commit** — `git commit -m "feat(mobile): eventos de funil do teste do hook (#113)"`.

**Checkpoint Phase 2:** app roda o fluxo ponta-a-ponta no dev client; rating persiste no Postgres; eventos no PostHog.

---

## Escopo negativo (não neste plano)

Set completo de 5 expressões (#114); custo/latência/versão server-side (#115); LGPD consent (#116); gate de segurança (#117); EAS/TestFlight (#118); Vision Camera / captura guiada real (M2); adapter fake-gcs/GCS real de rede (InMemoryStorage destrava hoje; adapter de rede é sub-tarefa de deploy).

## Self-Review

- **Cobertura #113 AC:** 3 telas → Task 7; plugado no `POST /generation` → Tasks 4/6/7; rating parece+tags → Tasks 1/5/7; tabela ratings + migration → Task 2; camada GCS input+output → Tasks 3/4; `anon_session_id` → Tasks 2/4/5. ✅
- **Realidade do código:** pipeline/enqueue/poll existem (Tasks partem deles); GCS + ratings são net-new (Tasks 2–5); `result.portraitUrl` passa a ser URL de bucket (Task 4). ✅
- **Tipos:** `PetExpression`/`SubmitRating`/`RatingView` (Task 1) consumidos consistentes em Tasks 2/5/7; `StoragePort.put`/`dataUrlToBytes` (Task 3) usados em Task 4. ✅
- **Aberto (decisão do Paulo, marcado nas issues):** o `PipelineGenerator` real espera data-url mas `inputPhotoRef` vira URL de bucket → integração real (buscar bytes por URL) fica pra quando ligar `GENERATION_MODE=real`; stub + testes de #113 não bloqueiam.

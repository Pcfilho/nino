# Nino — contexto

**Nino** = app B2C "companheiro digital do pet" (cão e gato), gerado pelo boilerplate do Paulo.
App-cêntrico, emocional e **neutro** (não vende ração). Alma dupla: **hook viral** = cartoon do
pet por IA (likeness real é crítico); **retenção** = núcleo de saúde (carteira/vacina/medicação
com confirmação de dose/peso/dieta) + mascote **Nino** que evolui com o cuidado real (anti-punição)
+ IA **"Dr. Pet"** (avatar do pet de jaleco; teleorientação com disclaimer CFMV, ancorada nos logs).

> **Fonte de verdade do produto:** `docs/research/petshop-vet-crm.md` (brief, 6 partes). Plano:
> Milestone 0 De-risk (spikes) → 1 Hook → 2 MVP. **Backlog operacional:** GitHub Issues
> (`Pcfilho/nino`) — `docs/research/nino-backlog.md` é o snapshot de origem congelado (ver
> `docs/product/README.md`). **Glossário de domínio:** `CONTEXT-MAP.md` (multi-context:
> `apps/mobile/CONTEXT.md` + `apps/api/CONTEXT.md`).

## Agent skills

### Issue tracker

Issues live as GitHub issues (`Pcfilho/nino`), via `gh` CLI. Not open-source — external PRs are
not a triage surface. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, default vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`) — none pre-exist in this repo's labels, create before first use.
See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: `CONTEXT-MAP.md` at root → `apps/mobile/CONTEXT.md` (apresentação/UX) +
`apps/api/CONTEXT.md` (dados/negócio). `docs/adr/` stays root-level (system-wide) for now. See
`docs/agents/domain.md`.

## Monorepo (Turborepo + pnpm)
`pnpm-workspace.yaml` (globs `apps/*`, `packages/*`, `nodeLinker: hoisted` — Metro exige) ·
`turbo.json` · `tsconfig.base.json` · `docker-compose.yml` (Postgres + fake-gcs).
**Fronteira:** `apps/*` nunca importa `apps/*` (falam por HTTP); `apps/*` importa `packages/*`.

- **`apps/mobile`** (`@nino/mobile`) — app **Expo** (SDK 56 / RN 0.85 / React 19.2 / Expo Router,
  mobile + web). Config própria: `app.json`, `metro.config.js`, babel, tailwind, `plopfile.mjs`,
  `src/`, `assets/`. Aqui valem as regras de mobile abaixo.
- **`apps/api`** (`@nino/api`) — backend dedicado **NestJS** (TS strict). ConfigModule + env Zod
  (`src/config/env.ts`), nestjs-pino, `ZodValidationPipe` global (nestjs-zod), `DrizzleModule`
  (Postgres, pool lazy), schema `users` + `generation_jobs` + migrations drizzle-kit, módulo de
  geração (controller enqueue/poll + JobStore Postgres + fila in-process + **pipeline v7 real**:
  Gemini vision+guard → Nano Banana Pro + style-anchor embarcado → cutout Recraft),
  `/health` + `/health/db`.
- **`packages/shared`** (`@nino/shared`) — contratos **Zod** + tipos inferidos + enums de domínio
  + `genId()` (uuidv7). Build `tsc` → `dist` (CJS); Nest consome o `dist` em runtime, Metro consome
  o `dist` por resolução clássica (não usar `unstable_enablePackageExports` — quebra expo-router).

## Backend = `apps/api` (NestJS)
Todo trabalho de backend novo vai em **`apps/api`** (NestJS), **não** em Expo API routes.
**Decisões de stack (autoridade):** `docs/backend/stack-decisions.md` (13 eixos) + ADRs
`docs/adr/0003`..`0006` (membership N:N, auth Clerk, Cloud Tasks, manter `@google/genai`).
Modelo de dados: `docs/backend/data-model-v1.md`.

> As Expo API routes (`apps/mobile/src/app/api/` + `src/server/`) foram **removidas** (PR #1).
> Não recriar backend em Expo. **Monetização (canon):** `docs/product/monetization.md`.

## Stack mobile
TypeScript strict, NativeWind (className), React Query, Zustand, i18next, PostHog.
**Módulos:** `billing` (RevenueCat, entitlement `pro`) · `notifications` (expo-notifications) ·
`ai` (cliente; geração via `apps/api`).
**Auth → Clerk** (`@clerk/expo`, dev client) substituindo Supabase — ver ADR 0004.

## Regras (escopo: `apps/mobile`)
1. Estilo via NativeWind (`className`) + `cn()`. Nada de StyleSheet salvo runtime/Reanimated.
2. Nada hardcoded: todo texto via `t()` (i18next), chaves em `src/i18n/resources.ts`.
3. `testID` kebab-case em elementos interativos.
4. Analytics sempre via `track(event, props)` — falha silenciosa.
5. Cores só dos tokens (`src/constants/tokens.js`) — fonte única (Tailwind + TS).
6. Alias `@/*` → `apps/mobile/src/*`.
7. **Segredos** (keys Gemini/Nano Banana, Recraft, Clerk) **só no servidor** (`apps/api`), nunca com
   prefixo `EXPO_PUBLIC_`. Geração de imagem é pipeline **assíncrono** (ver spikes S2/M16 e eixo 6).

## Estrutura
**`apps/mobile/src`**: `app` rotas Expo Router · `screens/<Nome>/{index,components,hooks}` ·
`components/ui` · `stores` (Zustand) · `hooks/queries` (React Query) · `schemas` (Zod) · `lib`.
**`apps/api/src`**: `config` (env Zod) · `db/{drizzle.module,schema,seed}` · `modules/<nome>/`
(controller→service→repository + ports) · `health`.

## Toolchain
Node 24 LTS (`.nvmrc` = fonte única; `engines.node` = `>=24`, `apps/api/Dockerfile` =
`node:24-slim`, `.github/actions/setup` lê o `.nvmrc`) · pnpm 11. Use `pnpm` para deps.
`engines` **não** é cerca (não há `engine-strict`), então `typecheck`/`lint`/`test` — na raiz e em
cada workspace — são prefixados por `scripts/check-node-version.js`, que recusa rodar em major
diferente do `.nvmrc` (#503). Se ele barrar: `nvm install 24 && nvm use 24`.

## Comandos
**Raiz (Turbo):** `pnpm dev` · `pnpm build` · `pnpm typecheck` · `pnpm lint` · `pnpm test`.
**Por app:** `pnpm --filter @nino/api <script>` / `pnpm --filter @nino/mobile <script>`
(atalhos: `pnpm api …` / `pnpm mobile …` / `pnpm shared …`).

- **Mobile dev:** `pnpm mobile dev` (`expo start`) — escolhe porta livre se 8081 ocupada.
  `pnpm mobile gen <generator>` (screen/component/store/query/schema/api/feature) ·
  `pnpm mobile e2e` (maestro).
- **API dev:** precisa Postgres (`docker compose up -d` ou local). Depois
  `pnpm api db:migrate` + `pnpm api db:seed`, então `pnpm api dev` (`nest start --watch`).

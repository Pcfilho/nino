> **EN summary** — **Nino** is a B2C "digital pet companion" app (dogs & cats): AI-generated cartoon avatars as the acquisition hook, with a pet-health core (vaccine wallet, medication tracking) and an AI assistant ("Dr. Pet") for retention. Built for the Brazilian market, hence the pt-BR docs — the code itself (identifiers, contracts, schemas) is in English.
>
> **Turborepo + pnpm monorepo:** `apps/mobile` (Expo SDK 56 — Expo Router, NativeWind, React Query, Zustand, i18next, PostHog) · `apps/api` (NestJS — Drizzle + Postgres, ports-and-adapters modules, Zod-validated env) · `packages/shared` (Zod contracts consumed by both sides). 220+ test files: colocated unit specs, API e2e against a real Postgres via testcontainers, Maestro device flows, and an LLM eval harness.
>
> Developed with an AI-agent-assisted workflow — the checked-in `CLAUDE.md` / `AGENTS.md` / `.agents/` scaffolding is deliberate: it's the context layer that lets coding agents work on this repo under CI, lint and test gates.

# Nino

**Nino** é o app B2C "companheiro digital do pet" (cão e gato): hook viral = cartoon do pet por IA;
retenção = núcleo de saúde (carteira/vacina/medicação) + mascote **Nino** + IA **"Dr. Pet"**.
É um **monorepo Turborepo + pnpm**. Contexto de produto em `CLAUDE.md`; glossário em `CONTEXT.md`.

## Estrutura
- **`apps/mobile`** (`@nino/mobile`) — app Expo (SDK 56, mobile + web; Expo Router, NativeWind,
  React Query, Zustand, i18next, PostHog).
- **`apps/api`** (`@nino/api`) — backend NestJS (TS strict): Drizzle + Postgres, env Zod, pino,
  módulo de geração, `/health` + `/health/db`.
- **`packages/shared`** (`@nino/shared`) — contratos Zod + tipos + enums de domínio + `genId()`.

## Quickstart
Node 24 LTS (`.nvmrc`) · pnpm 11.

```bash
pnpm install

# Postgres (+ fake-gcs) local
docker compose up -d        # ou um Postgres local em postgres://nino:nino@localhost:5432/nino

# API (NestJS)
cp apps/api/.env.example apps/api/.env
pnpm --filter @nino/api db:migrate
pnpm --filter @nino/api db:seed
pnpm --filter @nino/api dev          # nest start --watch (porta 8080)

# Mobile (Expo) — escolhe porta livre se 8081 ocupada
pnpm --filter @nino/mobile dev       # expo start (i/a/w para iOS/Android/Web)
```

Atalhos: `pnpm api <script>` · `pnpm mobile <script>` · `pnpm shared <script>`.

## Scripts (raiz, via Turbo)
`pnpm dev` · `pnpm build` · `pnpm typecheck` · `pnpm lint` · `pnpm test`.

## Arquitetura
Decisões de stack do backend (autoritativo): **`docs/backend/stack-decisions.md`** + ADRs em
`docs/adr/`. Modelo de dados: `docs/backend/data-model-v1.md`.

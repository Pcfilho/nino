# 🐾 Nino

**Nino** is a B2C "digital pet companion" app for dogs and cats: AI-generated cartoon avatars of your pet as the acquisition hook, with a pet-health core (vaccine wallet, medication tracking), the **Nino** mascot and an AI assistant (**"Dr. Pet"**) for retention. Built for the Brazilian market, so product docs and UI copy are pt-BR; the code itself (identifiers, contracts, schemas) is in English.

Developed with an AI-agent-assisted workflow. The checked-in `CLAUDE.md` / `AGENTS.md` / `.agents/` scaffolding is deliberate: it is the context layer that lets coding agents work on this repo under CI, lint and test gates. Product context lives in `CLAUDE.md`; glossary in `CONTEXT.md`.

## Structure

A **Turborepo + pnpm monorepo**:

- **`apps/mobile`** (`@nino/mobile`): Expo app (SDK 56, mobile + web; Expo Router, NativeWind, React Query, Zustand, i18next, PostHog).
- **`apps/api`** (`@nino/api`): NestJS backend (strict TS): Drizzle + Postgres, Zod-validated env, pino logging, the avatar-generation module, `/health` + `/health/db`.
- **`packages/shared`** (`@nino/shared`): Zod contracts + domain types, enums and `genId()`, consumed by both sides.

**Testing:** 220+ test files across the monorepo: colocated unit specs, API e2e against a real Postgres via testcontainers, Maestro device flows, and an LLM eval harness (`apps/api/eval/`).

## Quickstart

Node 24 LTS (`.nvmrc`) · pnpm 11.

```bash
pnpm install

# Local Postgres (+ fake-gcs)
docker compose up -d        # or a local Postgres at postgres://nino:nino@localhost:5432/nino

# API (NestJS)
cp apps/api/.env.example apps/api/.env
pnpm --filter @nino/api db:migrate
pnpm --filter @nino/api db:seed
pnpm --filter @nino/api dev          # nest start --watch (port 8080)

# Mobile (Expo) picks a free port if 8081 is taken
pnpm --filter @nino/mobile dev       # expo start (i/a/w for iOS/Android/Web)
```

Shortcuts: `pnpm api <script>` · `pnpm mobile <script>` · `pnpm shared <script>`.

## Scripts (root, via Turbo)

`pnpm dev` · `pnpm build` · `pnpm typecheck` · `pnpm lint` · `pnpm test`.

## Architecture

Backend stack decisions (authoritative): **`docs/backend/stack-decisions.md`** plus ADRs in `docs/adr/`. Data model: `docs/backend/data-model-v1.md`.

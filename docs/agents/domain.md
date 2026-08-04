# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Layout: multi-context

This repo is a Turborepo monorepo. Domain vocabulary is split by context (app), not global:

```
/
├── CONTEXT-MAP.md                     ← index, read this first
├── CONTEXT.md                         ← stub/redirect, kept for old inbound links
├── docs/adr/                          ← system-wide decisions (both contexts)
└── apps/
    ├── mobile/
    │   └── CONTEXT.md                 ← apresentação/UX vocabulary
    └── api/
        └── CONTEXT.md                 ← dados/negócio vocabulary
```

`packages/shared` has no `CONTEXT.md` of its own — it hosts the Zod contracts/enums
(`packages/shared/src/contracts`) that *implement* the terms defined in the two contexts above,
not new vocabulary.

Context-specific ADRs (if/when they show up) go in `apps/<app>/docs/adr/`. Until then, all ADRs
live in the root `docs/adr/`.

## Before exploring, read these

- **`CONTEXT-MAP.md`** at the repo root — points at `apps/mobile/CONTEXT.md` and
  `apps/api/CONTEXT.md`. Read whichever is relevant to the app you're touching; read both if the
  work crosses the `apps/mobile` ↔ `apps/api` boundary.
- **`docs/adr/`** — read ADRs that touch the area you're about to work in. Also check
  `apps/<app>/docs/adr/` for context-scoped decisions once those exist.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in the relevant context's `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

Some terms (e.g. "Cartoon do Pet", "Set de Expressões") are defined in *both* contexts, each with that context's facet (UX vs. pipeline/data) — read both definitions before using the term in output that spans mobile and api.

If the concept you need isn't in either glossary yet, that's a signal — either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders) — but worth reopening because…_

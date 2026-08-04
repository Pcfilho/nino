# S2 — Pipeline assíncrono de geração

**Status: ✅ CONCLUÍDO** (validado no protótipo e **implementado em produção** — PR #1, mergeada
2026-06-28). O que resta é evolução de produção, não de-risk (vive no **M16 · #38**).

## A pergunta (respondida)

`foto → geração → resultado` sem estourar timeout de request: **sim** — a API só enfileira e
responde `202 {jobId}`; o trabalho pesado roda desacoplado; o app faz poll do status.

## A implementação real (o que vale hoje)

`apps/api` (NestJS) — `src/modules/generation/`:

```
POST /generation      → enfileira job (tabela generation_jobs, Postgres), responde 202 na hora
worker/queue          → processa fora do request (fila in-process hoje; Cloud Tasks = ADR 0005)
GET  /generation/:id  → poll do status/resultado
```

- **JobStore = Postgres** (`generation_jobs`, claim condicional — idempotente).
- Ports nos boundaries: `Generator`, `QueuePort` (troca de fila sem tocar o domínio).
- Testes: `pnpm api test` (enqueue não gera; queued→done; falha→failed; claim único).

## Achado histórico (por que é assim)

O protótipo original rodou em **Expo API routes** (`src/server`) com `InMemoryJobStore` — provou o
fluxo, mas cada invocação serverless é processo isolado → estado dos jobs exige **store durável no
servidor**. A recomendação da época ("Supabase Postgres + QStash") foi **superseded** pelo pivô de
backend: NestJS dedicado + Cloud SQL + **Cloud Tasks** (ADRs 0004/0005; `docs/backend/
stack-decisions.md`). As Expo API routes foram removidas na PR #1.

## Pendências de produção (→ M16 · #38, não são mais spike)

- [ ] Fila in-process → **Cloud Tasks** (processor OIDC, retry/DLQ — ADR 0005).
- [ ] Fotos/resultados em **GCS** (signed URLs) em vez de payload inline.
- [ ] **QC anti-monstro** na saída.
- [ ] **Cap global de gasto/dia (kill switch)** — backstop de custo (`docs/product/monetization.md`).

## Decidiu

Arquitetura de backend de toda geração (enqueue → worker → poll) e onde mora o estado (Postgres).
O gerador real (pipeline v7 do S3) já está plugado — ver `S3-likeness-nano-banana.md`.

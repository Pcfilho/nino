# 5. Cloud Tasks (fila-como-port) em vez de BullMQ + Redis

Data: 2026-06-28
Status: Aceito

## Contexto

A stack proposta tinha BullMQ (Redis). Mas o deploy é **Cloud Run com scale-to-zero**, e BullMQ
assume um **worker always-on** que faz poll do Redis continuamente → força um serviço worker com
`min-instances≥1` (paga idle) + uma instância Redis (Memorystore ~$30-50/mês, ou Upstash). Para funda
solo bootstrapped, é infra e custo que a carga não justifica: geração = **baixo volume, jobs longos**
(10-30s), retryável. O POC já tem o seam certo (`enqueue` → `processNext` → `/tick` → `JobStore`),
que é exatamente a forma de uma fila push.

## Decisão

**Fila-como-port.** Prod = **Google Cloud Tasks** (push OIDC → endpoint processor interno); local =
drain in-process; testes = síncrono. **O processor é o mesmo código** nos três. Estado do job no
**Postgres** (`generation_jobs`, já modelado).

- **Idempotência** (Cloud Tasks é at-least-once): claim condicional na linha + dedupe por **task name
  = jobId**; job já `done` = no-op 2xx.
- **Retry/backoff:** config na queue (maxAttempts ~5, exponencial). Handler distingue **retryável**
  (provider 5xx/timeout → retorna 5xx) de **terminal/domínio** (`PetNotDetectedError` → 2xx + marca
  `failed`, não retenta).
- **Dead-letter:** Cloud Tasks não tem DLQ nativa → linhas `failed` no Postgres **são** a DLQ
  (detecta última tentativa por `X-CloudTasks-TaskRetryCount`) + endpoint de **replay** + alerta.
- **Status:** **poll** (`GET /generation/:id`) + push-fallback (expo-notifications) p/ app em
  background. SSE reservado pro chat (lá vive em 1 request/instância, sem backplane).

## Consequências

- ✅ **$0 idle**, sem Redis, GCP-nativo; é a evolução natural do POC.
- ✅ DX local resolvida pelo port (sem emulador).
- ⚠️ Perde o **transactional-enqueue** (a task vive noutro sistema) → usar **outbox** se a atomicidade
  enqueue+write importar.
- ⚠️ Idempotência é responsabilidade da aplicação (por design).
- ➡️ Sobe p/ BullMQ só se aparecer feature de fila que o Cloud Tasks não cobre.

## Rejeitado

- **BullMQ + Redis:** worker always-on + custo Redis brigam com scale-to-zero.
- **pg-boss:** mata o Redis, mas ainda é worker/poll (always-on) e pressiona o Cloud SQL.

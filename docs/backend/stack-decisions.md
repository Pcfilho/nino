# Nino backend — decisões de stack

> Resultado do grilling eixo-por-eixo (2026-06-28). Backend dedicado **NestJS** substituindo as
> Expo API routes do boilerplate. Decisões contrarian (onde a stack proposta mudou) têm ADR próprio
> em `docs/adr/`. Modelo de dados em [`data-model-v1.md`](./data-model-v1.md). Glossário em
> `CONTEXT.md`.

Legenda status: ✅ fechado · 🟡 em grilling.

## Notas de versão (validado por lean-research, 2026-06-28)

Review de recência dos pontos fechados — **nenhuma decisão revertida**; 3 updates acionáveis + 1
stay-put. (Confiança: capacidades `[firme]`; preços/IDs literais `[provável]`/`[incerto]`.)

- **Gemini models (eixo 7/9):** `gemini-3-pro-image-preview` **não deprecado** — foi pra **GA jun/2026**
  (existe id GA além do `-preview`; preferir o GA em prod). **Flash tier → `Gemini 3.1 Flash Image`
  (Nano Banana 2)** — mais novo/barato que o `gemini-2.5-flash-image` do POC; usar nos estados/sprites
  derivados. Reveal segue Gemini 3 Pro Image. ⚠️ SynthID watermark **não-opcional**.
- **💰 Batch/Flex mode (eixo 9 cost-router):** ~**50% do custo** (pro $0.134→$0.067/img), janela até 24h.
  O pipeline já é async (Cloud Tasks) → mandar **estados/sprites derivados em Batch**; **reveal fica no
  caminho rápido** (8-12s). `[provável]`
- **Clerk (eixo 5/12):** pacote renomeado **`@clerk/clerk-expo` → `@clerk/expo` v3 (Core 3 Signal API)**.
  **Google Sign-In nativo** (sem browser-redirect — melhor), `<Show>` substitui SignedIn/SignedOut/Protect,
  hooks reativos no lugar de `setActive`, `publishableKey` como prop. Exige **Expo SDK 53+** (estamos em
  56 ✓) e **dev client** (não Expo Go; app já tem `expo-dev-client` ✓). Ver ADR 0004.
- **Drizzle (eixo 3) — STAY PUT:** v1.0 **ainda BETA** (mid-2026). Ficar na linha **0.4x** (repo em 0.45.2 ✓);
  não adotar v1 beta. Workflow generate+migrate / never-push reafirmado.
- **NestJS (eixo 2/11) — heads-up:** v11 roda Node 24 (precisa `nest-cli ≥11.0.15`). **NestJS 12 (~Q3 2026)**
  = ESM + **Jest→Vitest default** + webpack→Rspack → reavaliar o test-runner do eixo 11 se subir pra v12.
- **Vercel AI SDK — skip confirmado:** AI SDK 6 (dez/2025) mais capaz, mas razão intacta; e o **default agora
  é Vercel AI Gateway** (acoplamento de plataforma) salvo provider direto → reforça a decisão. Ver ADR 0006.
- **Expo/RN base:** repo já no mais novo estável (Expo 56 / RN 0.85 / React 19.2 / TS 6.0.3). Sem upgrade.

## 1. Monorepo ✅
- **Decisão:** Turborepo + pnpm, **in-place** (app atual → `apps/mobile`), `apps/api` (Nest),
  `packages/shared` (contratos Zod), `apps/web` depois. `nodeLinker: hoisted` (Metro exige).
- **Regras de fronteira:** `apps/*` nunca importa `apps/*` (falam por HTTP); `apps/*` importa
  `packages/*`; `packages/shared` = só dep `zod` (consumido por Metro+Node+browser).
- **Rejeitado:** Nx (peso/lock-in p/ 4 packages); backend-only repo / 2 repos (perde type-safety
  Zod na hora).

## 2. NestJS ✅
- **Decisão:** monólito modular, camadas pragmáticas `controller → service → repository`. Tipos do
  Drizzle (`$inferSelect`) **são** os models v1 (sem entity/mapper). Ports/interface (token DI) nos
  boundaries externos (`Generator`, `QueuePort`, `StoragePort`, `LlmPort`) **e no repository dos
  módulos de saúde** — ver a nota abaixo. REST agora;
  `@nestjs/graphql` no **mesmo app** na v2 (clínica). Sem CQRS/event-bus na v1.
- **Rejeitado:** DDD/hexagonal completo (ceremônia num CRUD); Drizzle solto em controllers; apps
  separados owner/clinic (split só com dor de ops real).
- **Emenda (#142, 2026-07-25):** a regra original dizia "só nos boundaries externos", e quatro
  módulos de CRUD interno já a contrariavam — `pets` (#127), `immunizations` (#129), `medications`
  (#134) e `weights` (#140). Em vez de arrancar os quatro, o doc reconhece o padrão, porque a
  medição mostrou que ele **não é cerimônia**: o port é a costura que os specs usam para rodar a
  lógica de serviço **sem banco** (todos os quatro têm spec injetando um fake pelo token). Isso vale
  mais aqui do que valeria em outro projeto: as suítes e2e **não executam** hoje (#356), então o
  teste de serviço com fake é a única cobertura que de fato roda. A cerimônia que continua rejeitada
  é a outra — entity/mapper, agregados, event-bus. **Um port por repository de módulo é o teto**;
  se um módulo novo não tiver spec que use o port, ele não deve ter port.

## 3. Drizzle + Postgres ✅
- **Posse do pet:** M:N via `pet_members`, row-level multitenancy → **ADR 0003**.
- **Convenções:** ID = **uuidv7** mintável no client (`genId()` em shared); `timestamptz`
  (`created_at`/`updated_at`); soft-delete `deleted_at` (tombstone do sync). Tudo mirando
  offline-first (eixo 13).
- **Tooling:** schema por-módulo + barrel; `drizzle-kit generate`+`migrate` (**nunca push em
  prod**); migration = **Cloud Run Job pré-rollout** (não no boot). Seed idempotente. Índices nos
  FKs quentes + parciais `WHERE deleted_at IS NULL`.
- **Dois Drizzle separados:** api (postgres) ≠ mobile (sqlite/expo). Sync = eixo 13.

## 4. Zod compartilhado ✅
- **Decisão:** `@nino/shared` **source-only** (`exports: ./src/index.ts`, sem build) consumido via
  `tsconfig paths`. Validação Nest = **nestjs-zod** (`createZodDto` + `ZodValidationPipe` global +
  OpenAPI). Confirmado peer `zod ^4` (repo tem 4.4.3). Contrato **escrito à mão**, desacoplado do
  DB; `drizzle-zod` só interno na api.
- **Rejeitado:** ts-rest (amarração e2e boa, mas fraco em SSE/multipart/streaming — os hot paths do
  Nino).
- **Impl (F0, correção do "source-only"):** `@nino/shared` virou **build CJS via `tsc`** (`dist`),
  consumido pelo Nest em runtime via `main`. Metro consome o `dist` por resolução clássica. Tentar
  `source-only` no Metro via `unstable_enablePackageExports` **quebrou expo-router em runtime**
  (Object is not a function / ErrorBoundary undefined) — flag removida. Lição: bundle/typecheck
  passam, mas o crash só aparece **rodando no simulador**.

## 5. Auth ✅
- **Decisão:** **Clerk** (managed) → **ADR 0004**. Nest = resource server (verify networkless PEM);
  `users` local por `clerk_user_id`, sync webhook+JIT; `@Public()` pro hook anônimo; RBAC =
  membership no DB (Clerk Orgs só staff-clínica v2); refresh no provedor; token no `expo-secure-store`.
- **Rejeitado:** JWT self-hosted, Firebase, Supabase Auth, Auth0.

## 6. Fila / async ✅
- **Decisão:** **Cloud Tasks** + fila-como-port → **ADR 0005**. Processor OIDC-interno; idempotência
  por claim condicional + dedupe por task name; retry na queue (distingue retryável 5xx / terminal
  2xx+failed); DLQ = linhas `failed` + replay; status via **poll** (`GET`) + **push-fallback**
  (expo-notifications) p/ app em background.
- **Rejeitado:** BullMQ+Redis (worker idle + custo), pg-boss (ainda worker/poll), SSE no status
  (reintroduz backplane p/ ganhar 2s num job de 30s).

## 7. AI ✅
- **Decisão:** manter **`@google/genai`** em tudo, atrás de ports → **ADR 0006**. Visão = JSON mode
  + Zod guard (POC). Chat Dr Pet = streaming SSE + function-calling, tools read-only com **membership
  check**, guard CFMV (system prompt + guard de saída). Prompts = módulos TS versionados. Pipeline =
  `PipelineGenerator` do POC (visão→guard→portrait→cutout); guard trava custo antes do Nano Banana Pro.
- **Rejeitado:** Vercel AI SDK (camada + lag de feature p/ 1 provedor); híbrido (2 libs).

## 8. Eval ✅
- **Decisão:** **promptfoo** p/ texto/structured (chat + visão-guard); golden dataset rotulado em
  `apps/api/eval/` (fotos em **git-LFS**, consentidas); métricas persona/CFMV/groundedness/custo/
  latência + acurácia do guard; **LLM-as-judge** = `llm-rubric` built-in. CI: smoke-set em PR
  (path filter) + full nightly; **CFMV = gate zero-tolerância**; budget de custo.
- **Imagem (likeness):** **human spot-check na v1** (visual/subjetivo; LLM-vision-judge depois).
- **Rejeitado:** braintrust/autoevals cedo (dashboard hospedado só depois).

## 9. Observability + custo ✅
- **Decisão:** Pino (`nestjs-pino`, JSON stdout, **redact de PII**); **Langfuse Cloud** (free tier,
  redact — não subir foto crua) p/ traces+custo LLM; **cost-router** `ModelPolicy` task→modelo +
  custo por job + **quota por usuário** no DB (paywall = defesa de custo); `@nestjs/throttler` (foco
  no endpoint anônimo: IP + `anon_session_id`). **PostHog server-side** via port `track()` p/
  eventos server-authoritative (custo como prop → unit economics).
- **Adiado:** OpenTelemetry (1 serviço só; liga→Cloud Trace quando multi-serviço).

## 10. Cloud / infra ✅
- **Decisão:** Cloud Run (scale-to-zero) · **Cloud SQL** Postgres (connector, pool pequeno/PgBouncer
  se saturar) · **GCS** (não S3; signed URLs) · **Secret Manager** · GH Actions + **Artifact
  Registry** + deploy Cloud Run + migration Job · região **`southamerica-east1` (São Paulo)** (LGPD+
  latência). Gemini: **AI Studio key em dev / Vertex AI em prod** (mesmo SDK, flag por env).
- **Rejeitado:** S3 (cross-cloud), Neon (fora GCP, plano B se idle doer), Doppler/Vault (Secret
  Manager basta).
- **A confirmar no impl:** preços exatos `[incerto]`; pro-image via Vertex em SP `[incerto]`.

## 11. Dev workflow ✅
- **Decisão:** docker-compose = Postgres + `fake-gcs-server`; Cloud Tasks local = drain in-process
  (+ `/tick` dev). Scripts Turbo (`dev`/`db:migrate`/`db:seed`/`db:studio`/`test`/`typecheck`/
  `lint`/`eval`). Testes: Jest em todo lado (Nest default + jest-expo); unit com ports mockados;
  e2e `@nestjs/testing`+supertest contra Postgres via **testcontainers**; **LLM stubado nos testes**
  (real só no eval).
- **Rejeitado:** Vitest (não misturar 2 runners); compose-DB nos testes (estado compartilhado).

**Testcontainers + Colima (macOS):** duas variáveis, cada uma resolvendo um problema distinto:
```
export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"
export TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock
```
`DOCKER_HOST` porque o testcontainers-node não lê o docker context do Colima (espera
`/var/run/docker.sock`); sem ela: *"Could not find a working container runtime strategy"*.
`..._SOCKET_OVERRIDE` porque o reaper (Ryuk) monta o socket **dentro** do container e o caminho do
host não é montável via virtiofs; sem ela: *"mkdir .../docker.sock: operation not supported"* —
o override aponta o caminho de dentro da VM e o Ryuk volta a funcionar.

Não use `TESTCONTAINERS_RYUK_DISABLED=true`: verificado que não é necessário com as duas acima, e
desligar o reaper deixa container de teste órfão acumulando.

Sem isso o e2e falha por infra (não é bug no código) e vira ruído — e rodar e2e local de verdade
pega bug que unit+CI sozinhos não pegam (ver PRs #120, #136).

## 12. Sequência de implementação ✅
- **Decisão:** Fase 0 skeleton monorepo + **walking skeleton deployado** (de-risk infra) → Fase 1
  **slice geração anônima** (foto→gerar→reveal, sem auth) → Fase 2 auth Clerk + signup + **claim do
  job** → Fase 3 eval na geração → Fase 4+ saúde (retenção) / Dr Pet chat / billing. **deploy-first.**

## 13. Offline-first ✅
- **Decisão:** **NÃO offline-first real.** Concern validada — usuário de pet-app está quase sempre
  online; hook/chat são online por natureza; L3 (SQLite source-of-truth + sync bidirecional) =
  over-engineering. Vai de **L1 + L2-mirado** (decisão de **mobile**, backend = CRUD REST normal,
  **sem `/sync`**):
  - **L1:** React Query com cache **persistido** (MMKV/expo-sqlite) → carteira/pet/home offline.
  - **L2 só na ação crítica (confirmar dose):** mutação otimista + **outbox persistido** com flush no
    reconnect (não perde confirmação por blip de sinal). Resto = escrita online com retry.
- **Convenções mantidas** (uuidv7/`updated_at`/`deleted_at`): higiene boa, deixam o ID otimista limpo
  e a porta aberta se L3 um dia for preciso. Módulo `db` (expo-sqlite) = opcional (persister/local-only).
- **Rejeitado:** offline-first real / sync-engine (PowerSync/Electric) — valor baixo, custo alto.

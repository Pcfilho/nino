# Deploy do `apps/api` — Cloud Run (F0.8)

> **Status: LIVE em `real` — a geração em produção GASTA DINHEIRO A CADA REQUEST.**
> Medido na revisão viva em 2026-07-25 (`gcloud run revisions describe`): `GENERATION_MODE=real`,
> `APP_CHECK_ENABLED=true`, `STORAGE_DRIVER=gcs`. Até 2026-07-25 este cabeçalho dizia "LIVE em
> `stub`", o que era falso desde que o `real` foi ligado — doc errado sobre gasto real é armadilha
> para quem vier depois.
>
> Projeto `nino-500817`, região `southamerica-east1`, Cloud SQL `nino-pg`. **Build via Cloud Build**
> (`cloudbuild.yaml`) — amd64 nativo; o build local (colima/Apple Silicon) sai arm64 e o Cloud Run
> rejeita. Decisões em [`stack-decisions.md`](./stack-decisions.md) §10.
>
> ⚠️ **Os caps em produção NÃO são os defaults do código.** Confira antes de raciocinar sobre custo:
> `gcloud run revisions describe <rev> --format='yaml(spec.containers[0].env)'`. Um teto global alto
> combinado com ~US$ 0,18 por geração (`vision` + `image pro` + `cutout`) queima crédito rápido.
>
> **URL:** `https://nino-api-381343582148.southamerica-east1.run.app`
>
> ### ⚠️ Segurança antes de `GENERATION_MODE=real` + público
>
> O `POST /generation` é anônimo (hook). Aberto + real = endpoint pago sem auth → cost-DoS. Antes de
> flipar `real`: **Firebase App Check** (App Attest no iOS — prova app genuíno), **@nestjs/throttler**
>
> - quota por `anon_session_id`, cap diário global da aplicação e **budget/alerta** no GCP. Cert
>   pinning e Play Integrity ficam para a fase 2.

O servidor exige `X-Firebase-AppCheck` no `POST /generation`. Em desenvolvimento, somente um
`APP_CHECK_DEV_BYPASS_TOKEN` explicitamente configurado é aceito como bypass; produção rejeita esse
env e também rejeita `APP_CHECK_ENABLED=false`. A admissão é serializada no Postgres e aplica dois
caps em UTC antes de criar o job: por sessão anônima e global. Defaults seguros: 3/dia por sessão,
25/dia global e burst de 3/minuto; Paulo deve confirmar os valores reais antes do rollout.

Alvo (eixo 10): **Cloud Run** + **Cloud SQL (Postgres)** + **Artifact Registry** + **Secret
Manager**, região **`southamerica-east1`** (São Paulo). Gemini via **Vertex AI** em prod (flag).

## 1. Pré-requisitos GCP (uma vez)

```bash
PROJECT=<seu-projeto>; REGION=southamerica-east1
gcloud config set project $PROJECT
gcloud services enable run.googleapis.com artifactregistry.googleapis.com \
  sqladmin.googleapis.com secretmanager.googleapis.com cloudbuild.googleapis.com \
  storage.googleapis.com iamcredentials.googleapis.com
# Artifact Registry (imagens)
gcloud artifacts repositories create nino --repository-format=docker --location=$REGION
# Cloud SQL Postgres + DB/role nino (ajuste tier)
gcloud sql instances create nino-pg --database-version=POSTGRES_17 --tier=db-f1-micro --region=$REGION
gcloud sql databases create nino --instance=nino-pg
gcloud sql users create nino --instance=nino-pg --password=<senha>
```

### Bucket privado da aplicação (uma vez)

Produção usa `STORAGE_DRIVER=gcs` com ADC da service account do Cloud Run. As referências
persistidas são `gs://nino-assets/...`; respostas ao mobile recebem URL V4 temporária. O bucket
não deve ser público.

```bash
RUNTIME_SA="nino-api-runtime@$PROJECT.iam.gserviceaccount.com"
gcloud storage buckets describe gs://nino-assets --project "$PROJECT" || \
  gcloud storage buckets create gs://nino-assets --project "$PROJECT" \
    --location="$REGION" --uniform-bucket-level-access
gcloud storage buckets add-iam-policy-binding gs://nino-assets \
  --member="serviceAccount:$RUNTIME_SA" --role=roles/storage.objectUser
# Teto de retenção das fotos originais. O worker apaga no sucesso; esta lifecycle rule
# cobre falha/interrupção e remove qualquer jobs/<id>/input em no máximo 7 dias.
gcloud storage buckets update gs://nino-assets --project "$PROJECT" \
  --lifecycle-file=apps/api/gcs-lifecycle.json
# Necessário para getSignedUrl() assinar via ADC sem chave JSON.
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME_SA" \
  --member="serviceAccount:$RUNTIME_SA" \
  --role=roles/iam.serviceAccountTokenCreator --project "$PROJECT"
```

## 2. Secrets (Secret Manager)

`DATABASE_URL` usa o binding nativo do Cloud Run porque também alimenta o migration job. As chaves
da aplicação são lidas em runtime por referências `SECRET_*`, com cache em memória e fallback para
env direta somente em development/test: `GOOGLE_API_KEY`, `RECRAFT_API_KEY`, `POSTHOG_API_KEY`,
`CLERK_SECRET_KEY`, `ANTHROPIC_API_KEY` e `REVENUECAT_WEBHOOK_AUTHORIZATION`. O CSV
`CLERK_AUTHORIZED_PARTIES` também usa binding nativo para preservar vírgulas sem escapar o
delimitador do `gcloud`; `CLERK_JWT_KEY` é chave pública e pode continuar como configuração comum.

```bash
printf 'postgres://nino:<senha>@/nino?host=/cloudsql/<CONN_NAME>' | gcloud secrets create DATABASE_URL --data-file=-
printf '<key>' | gcloud secrets create GOOGLE_API_KEY --data-file=-
printf '<key>' | gcloud secrets create RECRAFT_API_KEY --data-file=-
printf '<key>' | gcloud secrets create POSTHOG_API_KEY --data-file=-
printf '<key>' | gcloud secrets create CLERK_SECRET_KEY --data-file=-
printf '<azp-1>,<azp-2>' | gcloud secrets create CLERK_AUTHORIZED_PARTIES --data-file=-
printf '<key>' | gcloud secrets create ANTHROPIC_API_KEY --data-file=-
printf '<random webhook authorization value>' | gcloud secrets create REVENUECAT_WEBHOOK_AUTHORIZATION --data-file=-

RUNTIME_SA="nino-api-runtime@$PROJECT.iam.gserviceaccount.com"
gcloud iam service-accounts create nino-api-runtime
for SECRET in GOOGLE_API_KEY RECRAFT_API_KEY POSTHOG_API_KEY CLERK_SECRET_KEY CLERK_AUTHORIZED_PARTIES ANTHROPIC_API_KEY REVENUECAT_WEBHOOK_AUTHORIZATION; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --member="serviceAccount:$RUNTIME_SA" \
    --role=roles/secretmanager.secretAccessor
done
```

`<CONN_NAME>` = `gcloud sql instances describe nino-pg --format='value(connectionName)'`.

## 3. Build + push + deploy (manual, primeiro pass)

```bash
IMAGE="$REGION-docker.pkg.dev/$PROJECT/nino/nino-api:$(git rev-parse --short HEAD)"
gcloud auth configure-docker $REGION-docker.pkg.dev --quiet
docker build -f apps/api/Dockerfile -t "$IMAGE" .   # ⚠️ validar este build primeiro
docker push "$IMAGE"

CONN=$(gcloud sql instances describe nino-pg --format='value(connectionName)')
gcloud run deploy nino-api --image "$IMAGE" --region $REGION --allow-unauthenticated \
  --service-account "$RUNTIME_SA" \
  --add-cloudsql-instances "$CONN" \
  --set-secrets DATABASE_URL=DATABASE_URL:latest,CLERK_AUTHORIZED_PARTIES=CLERK_AUTHORIZED_PARTIES:latest \
  --set-env-vars "NODE_ENV=production,PUBLIC_API_ORIGIN=https://nino-api-42b3z7n7mq-rj.a.run.app,STORAGE_DRIVER=gcs,GCS_BUCKET=nino-assets,GCS_SIGNED_URL_TTL_SECONDS=3600,GENERATION_MODE=real,APP_CHECK_ENABLED=true,FIREBASE_PROJECT_ID=$PROJECT,SECRET_GOOGLE_API_KEY=projects/$PROJECT/secrets/GOOGLE_API_KEY/versions/latest,SECRET_RECRAFT_API_KEY=projects/$PROJECT/secrets/RECRAFT_API_KEY/versions/latest,SECRET_POSTHOG_API_KEY=projects/$PROJECT/secrets/POSTHOG_API_KEY/versions/latest,SECRET_CLERK_SECRET_KEY=projects/$PROJECT/secrets/CLERK_SECRET_KEY/versions/latest,SECRET_REVENUECAT_WEBHOOK_AUTHORIZATION=projects/$PROJECT/secrets/REVENUECAT_WEBHOOK_AUTHORIZATION/versions/latest"
```

`NODE_ENV=production` + `GENERATION_MODE=real` falha no bootstrap se `STORAGE_DRIVER` não for
`gcs`; isso impede um rollout pago que volte a persistir URLs `localhost:4443`.

**Nunca setar `STORAGE_EMULATOR_HOST` no Cloud Run** (#400). O SDK `@google-cloud/storage` lê essa
variável no construtor e troca o endpoint autenticado pelo emulador — mesmo com `STORAGE_DRIVER=gcs`
e ADC válido, toda escrita vai para `localhost:4443` em silêncio. Não é convenção: `env.ts` rejeita
a variável quando `NODE_ENV=production`, então um rollout que a inclua **falha no boot**, não em
produção. Ela é exclusiva do fake-gcs em dev.

## Retenção e exclusão no storage

- A foto original em `jobs/<id>/input` é apagada imediatamente quando a geração conclui. A
  lifecycle rule acima limita resíduos de jobs falhos ou interrompidos a sete dias.
- Cartoon e set de expressões permanecem enquanto existir a conta ou outro tutor do pet.
- Anexos médicos permanecem enquanto existir a conta ou outro tutor do pet.
- `DELETE /account` **apaga as linhas de verdade** (não é `deletedAt`): o usuário, os pets
  exclusivos com todo o histórico de saúde por cascade, e os jobs de geração. Pet compartilhado
  sobrevive porque é do co-tutor — sai só o vínculo, e a autoria nas linhas dele vira `NULL`.
  Fica em `account_deletion_events` apenas a prova anônima de que o pedido foi atendido (quando e
  quanto), sem nada que identifique pessoa ou pet.
- **Ordem obrigatória: banco primeiro, bucket depois do commit.** O bucket não tem rollback —
  apagar o objeto antes de commitar destrói dado de quem NÃO conseguiu se excluir. A intenção de
  apagar é gravada na tabela `storage_deletions` dentro da mesma transação; o objeto morre depois.
  Se o processo cair no meio, sobra objeto órfão (recuperável pela varredura), nunca dado perdido.
- A exclusão no adapter é idempotente: objeto já ausente não transforma retry em falha.

- **Varredura** (`pnpm api storage:sweep`): drena `storage_deletions`, reprocessando o que falhou,
  e expira as gerações **anônimas** vencidas. Sai com código **1** quando alguma ref esgotou as
  tentativas — é assim que um agendador percebe que existe objeto que deveria ter morrido e não
  morreu. Knobs: `STORAGE_SWEEP_BATCH_SIZE` (200), `STORAGE_SWEEP_MAX_ATTEMPTS` (5),
  `ANONYMOUS_GENERATION_RETENTION_DAYS` (30).
- **Geração anônima** existe porque o funil aha-first gera **antes** do signup: não há conta para
  excluir nem titular que possa pedir eliminação. O prazo é a única proteção possível ali, e o
  volume cresce a cada uso do funil.

> **Pendente:** a varredura ainda **não está agendada** — hoje é um comando que alguém roda. O
> próximo degrau é Cloud Scheduler chamando um Cloud Run Job com esta imagem. Enquanto isso,
> consulte `storage_deletions` para saber o que ficou para trás:
>
> ```sql
> SELECT reason, count(*), max(attempts) FROM storage_deletions GROUP BY reason;
> ```

Antes de cada deploy, confira se a regra continua aplicada:

```bash
gcloud storage buckets describe gs://nino-assets --project "$PROJECT" \
  --format='json(lifecycle_config)'
```

## 4. Migrations (job one-shot pré-rollout — eixo 3)

`drizzle-kit` é **devDep** → **não** está na imagem de prod (`pnpm deploy --prod`). Opções:

- **A (recomendado):** Cloud Run **Job** com uma imagem `--target build` (tem devDeps + drizzle-kit),
  rodando `pnpm --filter @nino/api db:migrate`, executado **antes** do `run deploy`.
- **B:** aplicar os SQLs de `apps/api/drizzle/*.sql` com `psql`/Cloud Build.

A finalizar no pass real (escolher A ou B + amarrar no pipeline). Nunca `drizzle-kit push` em prod.

### ⚠️ Deploy manual: a migration NÃO vem junto (#463)

O `deploy-api.yml` faz a ordem certa (build → migration Job → `run deploy`), mas **o Actions está
morto por billing**: todo deploy hoje é manual, e `gcloud run deploy` sozinho **não roda migration
nenhuma**. Medido em 2026-07-25: a última execução do Job `nino-api-migrate` foi em
**2026-07-22T23:34Z**, e desde então quatro migrations entraram na `main` sem chegar ao banco.

Antes de qualquer `gcloud run deploy` manual, responda esta pergunta com um comando, não de memória:

```bash
# 1. até onde o banco foi migrado?
gcloud run jobs executions list --job nino-api-migrate --project "$PROJECT" --region "$REGION" --limit 3
# 2. o que entrou na main depois disso?
git log --since="<data da última execução>" --name-only -- apps/api/drizzle/*.sql
```

Se houver migration nova, o Job precisa ser **reapontado para uma imagem `--target build` da `main`
atual** — a que ele guarda é a do último deploy, e executá-lo sem trocar a imagem aplica só o que
aquela imagem conhece (armadilha dentro da armadilha: quem "rodou o job de migration" acha que
resolveu e não resolveu):

```bash
# 1. imagem do stage `build` (tem drizzle-kit), no Cloud Build — não gasta máquina local
gcloud builds submit --config cloudbuild.migrate.yaml --project "$PROJECT" .

# 2. reaponta o Job e roda
gcloud run jobs update nino-api-migrate --project "$PROJECT" --region "$REGION" \
  --image "$REGION-docker.pkg.dev/$PROJECT/nino/nino-api-build:$(git rev-parse --short HEAD)"
gcloud run jobs execute nino-api-migrate --project "$PROJECT" --region "$REGION" --wait

# 3. só então o rollout do código
```

**Confira lendo o BANCO, não a saída do comando.** `MIGRATION_OK` no log diz que o processo saiu
com 0, não o que existe no schema. O jeito barato de perguntar ao banco é um Job efêmero com a
mesma receita do `nino-api-migrate` (imagem de runtime serve, `pg` está lá) rodando:

```sql
select count(*) from drizzle.__drizzle_migrations;
select table_name from information_schema.tables where table_schema='public' and table_name in (...);
```

Foi assim que se mediu, em 2026-07-25, que produção estava em 27 migrations (até a `0026`) e passou
a 31 depois da execução — e o Job efêmero foi **apagado em seguida**, para não virar zumbi.

**A ordem importa e não é simétrica:** aplicar migration antes do código é inócuo (colunas novas
que ninguém lê); subir código antes da migration é incidente — a coluna
`generation_jobs.app_instance_id` está no caminho de admissão de TODA geração, e sem ela o funil
de aquisição responde 500.

## 5. CI/CD (GitHub Actions) — **deploy gated OFF por default**

Os workflows já vivem em `.github/workflows/` (não mais só doc). Auth keyless via **Workload
Identity Federation** (sem chave de SA no repo). O deploy **não** roda até ser ligado — assim ativar
o Actions não quebra todo push enquanto a infra (WIF + secrets) não existe.

| Workflow         | Gatilho                                                      | Gate (default OFF)                  |
| ---------------- | ------------------------------------------------------------ | ----------------------------------- |
| `ci.yml`         | PR + push main                                               | **não é gated** — dois jobs, `lint` e `unit`, rodam sempre |
| `deploy-api.yml` | push main (paths `apps/api`,`packages/shared`,lock) + manual | `vars.DEPLOY_API_ENABLED == 'true'` |

> **Esta tabela já mentiu.** Até a #477 ela listava também `eval-nightly.yml` e `e2e.yml`, e
> atribuía ao `ci.yml` os jobs `e2e-api` e `eval-smoke`. Nenhum dos quatro existe: `.github/workflows/`
> tem exatamente `ci.yml` (jobs `lint` e `unit`) e `deploy-api.yml`. Doc que promete gate inexistente
> é pior que doc ausente — quem lê conclui que está coberto. Antes de editar esta tabela, rode
> `ls .github/workflows/` e leia os jobs. Hoje o Actions ainda está parado por billing, então o
> critério de merge é o **gate local** (`pnpm turbo run typecheck lint test --force`).

`deploy-api.yml` faz: WIF auth → `docker build` (runner ubuntu = amd64 nativo) targets `runtime` +
`build` → push → **migration Job** (Cloud Run Job com a imagem `build`, tem drizzle-kit — §4 opção A)
→ `gcloud run deploy` → smoke `/health`+`/health/db`. `GENERATION_MODE` = **`stub` por default**
(seguro); `real` só via `vars.GENERATION_MODE=real` **depois** dos controles do §Segurança.

### Emergência de custo — desligar Dr. Pet

Em incidente, faça os dois passos nesta ordem. O primeiro contém imediatamente, sem rebuild nem
push de imagem:

```bash
gcloud run services update <serviço> --region <região> \
  --update-env-vars DRPET_KILL_SWITCH=true
```

`--update-env-vars` faz merge com as env vars existentes, portanto não remove secrets nem os
outros knobs do serviço. Assim que a revisão do Cloud Run ficar pronta, novos
`POST /pets/:petId/chat/conversations/:conversationId/messages` respondem `503` com
`drpet_kill_switch_enabled` **antes** de enfileirar ou chamar Anthropic; retries idempotentes de
um turno já criado continuam retornando o turno existente.

Em seguida, torne a contenção durável para que o próximo deploy não a desfaça:

```bash
gh variable set DRPET_KILL_SWITCH --body true
```

> **Atenção:** o passo imediato sozinho é temporário. O deploy usa `--set-env-vars`, que
> substitui o conjunto de variáveis pelo valor das `vars.` do repositório. Sem o segundo passo,
> qualquer deploy posterior pode reativar o Dr. Pet silenciosamente.

Para reativar após o incidente, faça a ordem inversa: primeiro persista `false` no repositório e
depois aplique-o ao serviço.

```bash
gh variable set DRPET_KILL_SWITCH --body false
gcloud run services update <serviço> --region <região> \
  --update-env-vars DRPET_KILL_SWITCH=false
```

Auditoria de geração: havia controles de admissão já propagados (`GENERATION_MODE`, throttle e
caps), mas os parâmetros de QC e custo ficavam nos defaults do container. O workflow agora passa
**todos** os `GENERATION_*` configuráveis por `vars.`, portanto também não há lacuna para uma
correção urgente de preço ou QC. Todos os knobs de custo do Dr. Pet seguem o mesmo padrão.

**Para ativar o deploy** (uma vez): configurar WIF no GCP, criar os secrets/vars abaixo, então
`vars.DEPLOY_API_ENABLED=true`.

- **Secrets:** `GCP_PROJECT_ID`, `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `GCP_RUNTIME_SA`, `CLOUD_SQL_INSTANCE`
  (connection name p/ `--add-cloudsql-instances`); `ANTHROPIC_API_KEY` (só p/ eval Dr. Pet).
- **Variables:** `DEPLOY_API_ENABLED`, `EVAL_SMOKE_ENABLED`, `EVAL_FULL_ENABLED` (`true` p/ ligar);
  `GCP_REGION` (default `southamerica-east1`), `GENERATION_MODE` (default `stub`),
  `FIREBASE_PROJECT_ID`, `GENERATION_THROTTLE_TTL_MS`, `GENERATION_THROTTLE_LIMIT`,
  `GENERATION_DAILY_SESSION_LIMIT`; `GENERATION_DAILY_GLOBAL_LIMIT` (default 25),
  `GENERATION_DAILY_ACQUISITION_RESERVE` (default 15) e
  `GENERATION_DAILY_REGENERATION_LIMIT` (default 10). Os valores 15/10 foram decididos por Paulo e
  permanecem configuráveis por env; alterar essa política exige decisão dele. A invariável é
  regeração nunca consumir a reserva de aquisição. Para elevar o teto **sem deploy** (campanha de
  marketing, ou o Paulo precisando testar depois de estourar a cota), use a campanha de geração —
  `pnpm api campaign open` — em vez de mexer nestas vars: `docs/backend/generation-campaign.md`.
  `GENERATION_CAMPAIGN_TTL_MS` (default 30000) é quanto cada instância leva para ver a campanha,
  `GENERATION_QC_MIN_DIMENSION`, `GENERATION_QC_RETRY_BACKOFF_MS`,
  `GENERATION_VISION_MODEL`, `GENERATION_VISION_COST_USD`, `GENERATION_VISION_INPUT_USD_PER_MILLION`,
  `GENERATION_VISION_OUTPUT_USD_PER_MILLION`, `GENERATION_IMAGE_PRO_COST_USD`,
  `GENERATION_IMAGE_FLASH_COST_USD`, `GENERATION_CUTOUT_COST_USD`, `DRPET_MODEL` (default: `gemini-3-flash-preview`),
  `DRPET_THROTTLE_TTL_MS`, `DRPET_THROTTLE_LIMIT`, `DRPET_DAILY_MESSAGE_LIMIT_FREE`,
  `DRPET_DAILY_MESSAGE_LIMIT_PRO`,
  `DRPET_DAILY_GLOBAL_LIMIT`, `DRPET_KILL_SWITCH`, `DRPET_INPUT_COST_USD_PER_MILLION`,
  `DRPET_OUTPUT_COST_USD_PER_MILLION` e as refs completas
  `SECRET_GOOGLE_API_KEY_REF`, `SECRET_RECRAFT_API_KEY_REF`, `SECRET_POSTHOG_API_KEY_REF`,
  `SECRET_CLERK_SECRET_KEY_REF`, `SECRET_ANTHROPIC_API_KEY_REF`,
  `SECRET_REVENUECAT_WEBHOOK_AUTHORIZATION_REF`.

  São variables de **repositório**: o gate no `if:` do job é avaliado antes de o environment ficar
  disponível.

### 5.1 Workload Identity Federation (sem chave JSON)

Estes comandos criam uma identidade exclusiva para o repositório `Pcfilho/nino`. Execute com uma
conta que possa administrar IAM no projeto. Substitua somente `PROJECT_ID`; os demais nomes são
estáveis e usados nos passos seguintes.

```bash
PROJECT_ID=<seu-projeto>
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
POOL=nino-github
PROVIDER=nino-repo
DEPLOY_SA_NAME=nino-github-deploy
DEPLOY_SA="$DEPLOY_SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com \
  --project "$PROJECT_ID"

gcloud iam workload-identity-pools create "$POOL" \
  --project "$PROJECT_ID" \
  --location global \
  --display-name 'Nino GitHub Actions'

gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" \
  --project "$PROJECT_ID" \
  --location global \
  --workload-identity-pool "$POOL" \
  --display-name 'Pcfilho/nino' \
  --issuer-uri 'https://token.actions.githubusercontent.com' \
  --attribute-mapping 'google.subject=assertion.sub,attribute.repository=assertion.repository' \
  --attribute-condition "assertion.repository == 'Pcfilho/nino'"

gcloud iam service-accounts create "$DEPLOY_SA_NAME" \
  --project "$PROJECT_ID" \
  --display-name 'Nino GitHub deploy'

for ROLE in roles/artifactregistry.writer roles/run.admin roles/cloudsql.client; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:$DEPLOY_SA" \
    --role="$ROLE"
done

# Permite ao deploy anexar a runtime SA e executar o migration job com ela.
RUNTIME_SA="nino-api-runtime@$PROJECT_ID.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$RUNTIME_SA" --project "$PROJECT_ID" >/dev/null 2>&1 || \
  gcloud iam service-accounts create nino-api-runtime \
    --project "$PROJECT_ID" --display-name 'Nino API runtime'
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$RUNTIME_SA" \
  --role=roles/cloudsql.client
for SECRET in DATABASE_URL GOOGLE_API_KEY RECRAFT_API_KEY POSTHOG_API_KEY CLERK_SECRET_KEY CLERK_AUTHORIZED_PARTIES ANTHROPIC_API_KEY REVENUECAT_WEBHOOK_AUTHORIZATION; do
  gcloud secrets add-iam-policy-binding "$SECRET" \
    --project "$PROJECT_ID" \
    --member="serviceAccount:$RUNTIME_SA" \
    --role=roles/secretmanager.secretAccessor
done
gcloud iam service-accounts add-iam-policy-binding "$RUNTIME_SA" \
  --project "$PROJECT_ID" \
  --member="serviceAccount:$DEPLOY_SA" \
  --role=roles/iam.serviceAccountUser

# Autoriza somente workflows deste repositório a impersonar a deploy SA.
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" \
  --project "$PROJECT_ID" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/Pcfilho/nino"
```

O provider deve ser salvo no formato completo, não como URL nem como nome curto:

```bash
WIF_PROVIDER="projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER"
CLOUD_SQL_INSTANCE=$(gcloud sql instances describe nino-pg \
  --project "$PROJECT_ID" --format='value(connectionName)')
```

### 5.2 Secrets do environment `production` no GitHub

Crie o environment se necessário e grave apenas identificadores — o GitHub Actions não recebe uma
chave JSON de Service Account. Os valores das APIs permanecem no Secret Manager. O Cloud Run recebe
as referências `SECRET_*_REF`, que a aplicação resolve no boot. Dois valores usam binding nativo
`--set-secrets`: `DATABASE_URL`, porque também alimenta o migration job, e
`CLERK_AUTHORIZED_PARTIES`, porque seu CSV pode conter vírgulas.

```bash
gh api --method PUT repos/Pcfilho/nino/environments/production
gh secret set GCP_WIF_PROVIDER --env production --body "$WIF_PROVIDER"
gh secret set GCP_DEPLOY_SA --env production --body "$DEPLOY_SA"
gh secret set GCP_RUNTIME_SA --env production --body "$RUNTIME_SA"
gh secret set GCP_PROJECT_ID --env production --body "$PROJECT_ID"
gh secret set CLOUD_SQL_INSTANCE --env production --body "$CLOUD_SQL_INSTANCE"

gh secret list --env production
gh variable list
```

Como o job declara `environment: production`, esses cinco secrets devem existir nesse environment
(não apenas no escopo do repositório). `GCP_REGION` é opcional e mantém o default
`southamerica-east1`. Não crie `DEPLOY_API_ENABLED` ainda.

### 5.3 Checklist exclusivo do Paulo

Somente o Paulo, com acesso administrativo ao projeto e ao repositório, pode concluir o armamento:

1. Criar o pool/provider WIF e a deploy SA no GCP, aplicar os bindings IAM acima e conferir que a
   runtime SA existe.
2. Criar/atualizar no Secret Manager `DATABASE_URL`, `GOOGLE_API_KEY`, `RECRAFT_API_KEY`,
   `POSTHOG_API_KEY`, `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES`, `ANTHROPIC_API_KEY` e
   `REVENUECAT_WEBHOOK_AUTHORIZATION` e conceder `roles/secretmanager.secretAccessor` à runtime SA.
   Preencher as variables `SECRET_*_REF` apenas para as chaves da aplicação; os bindings nativos de
   `DATABASE_URL` e `CLERK_AUTHORIZED_PARTIES` usam os nomes estáveis dos secrets. Este último contém
   os `azp` aceitos pela instância Clerk do ambiente.
3. Criar os cinco secrets do environment `production` no GitHub com os valores reais.
4. Revisar o provider, os bindings e os secrets com os comandos de listagem acima; enquanto o gate
   estiver desligado, uma execução manual será corretamente marcada como skipped.
5. Quando o preflight estiver concluído, criar a variable de **repositório** com
   `gh variable set DEPLOY_API_ENABLED --body true`, disparar o workflow manualmente e verificar
   migration job, rollout e smoke checks. Esta entrega não liga o gate.

### Gates manuais do Paulo antes de `GENERATION_MODE=real`

1. Criar/vincular o app iOS no Firebase, habilitar App Check com App Attest e preencher
   `FIREBASE_PROJECT_ID`; o app deve enviar o token no header `X-Firebase-AppCheck`.
2. Confirmar os quatro limites de geração acima (os defaults são deliberadamente baixos).
3. Criar/ajustar o budget e os alertas no Cloud Billing. **O valor já está decidido: R$720/mês ≈
   US$132**, que é o que `GENERATION_DAILY_GLOBAL_LIMIT` = 25/dia custa (#359, 26/07/2026 — a
   aritmética está em `provider-spend-monitoring.md`). Alertas em 50/90/100%. O cap da aplicação
   impede novos jobs, mas o GCP Budget é alerta e não desliga consumo automaticamente.
4. Criar as quatro versões reais no Secret Manager, preencher as quatro refs do GitHub Environment
   e conceder `roles/secretmanager.secretAccessor` somente à `GCP_RUNTIME_SA`.

## 6. Verificar

```bash
URL=$(gcloud run services describe nino-api --region $REGION --format='value(status.url)')
curl -s $URL/health && curl -s $URL/health/db
```

## Status / pendências

- [x] `docker build` validado (colima, arm64) — builda + roda + `/health`. 453MB, `pnpm deploy --prod --legacy`.
- [x] Projeto GCP `nino-500817` + Cloud SQL `nino-pg` + Artifact Registry `nino` + secret `DATABASE_URL`.
- [x] Migration: **proxy local one-off** (`cloud-sql-proxy` + `drizzle-kit migrate`) — `users`+`generation_jobs` aplicadas.
- [x] **Deploy LIVE em `stub`** (Cloud Build amd64 → Cloud Run + Cloud SQL via socket). `/health/db` + geração stub OK.
- [ ] **Budget/alerta** no GCP: subir para **R$720/mês ≈ US$132** + alertas 50/90/100% (#359 — valor
      decidido, aplicação no console é ação do Paulo; Budget não é hard cap).
- [x] **Gate server-side p/ `real`+público:** App Check obrigatório + throttler/quota + cap diário.
- [ ] **App iOS:** habilitar App Attest no Firebase e enviar `X-Firebase-AppCheck` (gate do Paulo/Mel).
- [x] **CI/CD:** `ci.yml` (jobs `lint` e `unit`) + `deploy-api.yml` (WIF + migration Job), gated
      OFF por default (§5). O escopo maior que já esteve escrito aqui — e2e por testcontainers,
      `eval-smoke`, `eval-nightly.yml` — **foi cortado e nunca voltou** (#212/#213); a doc seguiu
      afirmando que existia até a #477. E2E da API não roda desde a #356.
- [ ] Ativar deploy: WIF no GCP + secrets/vars + `vars.DEPLOY_API_ENABLED=true` (ver §5). Migration
      Job (Cloud Run Job c/ imagem `--target build`) está no `deploy-api.yml` mas **não rodado em prod ainda**.
- [ ] Vertex AI (em vez de AI Studio key) + confirmar pro-image em SP.

## Ligar a varredura de storage em produção (#422)

A varredura da #392 existe e **hoje só roda na mão**. Enquanto ninguém a agenda, o outbox
`storage_deletions` acumula e o direito de eliminação continua não sendo exercido de fato.

### Passo 0, obrigatório: ENSAIO primeiro

```bash
pnpm api storage:sweep --dry-run                 # da máquina do operador (Cloud SQL proxy)
node dist/ops/storage-sweep.js --dry-run         # mesma máquina, sobre o dist já compilado
```

O ensaio roda da **máquina do operador**, nas duas formas. Pelo Job (`gcloud run jobs execute
nino-storage-sweep --args ...`) só faz sentido depois que o Job existir — e criar o Job é o Passo 1,
que vem DEPOIS do ensaio. Não existe (ainda) um Job de ensaio separado.

Não apaga nada, não gasta tentativa e não toca no banco: lista as refs que a próxima passada
tiraria do bucket. **A primeira execução real apaga dado de usuário e não tem desfazer** — olhar a
lista antes é o que separa "a varredura funciona" de "a varredura funcionou como eu imaginava".

O ensaio **não** simula a expiração por prazo (geração anônima e foto original): as duas acontecem
dentro de transações que também escrevem, e simulá-las exigiria duplicar o SQL — SQL duplicado
mente com o tempo. Ele mostra o que já está na fila, que é o que efetivamente sai na próxima
passada.

### Passo 1: Cloud Run Job + Cloud Scheduler

Usa a MESMA imagem do serviço, só com outro comando.

**O comando é `node dist/ops/storage-sweep.js`, e não `pnpm api storage:sweep` (#459).** Dois
motivos, os dois medidos e nenhum deles "não tem pnpm no container" (tem: o stage `runtime` herda
o `corepack enable` do stage base):

1. `api` é alias do workspace RAIZ (`"api": "pnpm --filter @nino/api"`), e a imagem carrega só o
   pacote `@nino/api` em `/app` — aquele script não existe lá dentro;
2. `ts-node`/`tsx` são devDependencies, e o `pnpm deploy --prod` do build as remove.

O `pnpm api storage:sweep` da seção anterior é o comando de **máquina de operador** (com acesso ao
banco); dentro do container o artefato que roda é o JavaScript compilado, com `node` puro.

#### Contexto medido em 2026-07-25 (revisão viva `nino-api-00012-czq`)

Lido do serviço no ar com `gcloud run services describe nino-api`, para o Job nascer igual ao que
já funciona:

| item | valor |
| --- | --- |
| projeto / região | `nino-500817` / `southamerica-east1` |
| service account de runtime | `381343582148-compute@developer.gserviceaccount.com` |
| instância Cloud SQL anexada | `nino-500817:southamerica-east1:nino-pg` |
| `DATABASE_URL` | secret `DATABASE_URL:latest` (Secret Manager) |
| storage | `STORAGE_DRIVER=gcs`, `GCS_BUCKET=nino-assets` |

#### Env mínima do Job (não é a mesma do serviço, e a diferença importa)

A varredura sobe o `AppModule` inteiro, então ela passa pela **mesma validação Zod** do serviço —
com `NODE_ENV=production` isso obriga coisas que parecem não ter nada a ver com apagar arquivo:

- `APP_CHECK_ENABLED=true` **e** `FIREBASE_PROJECT_ID` (regra: App Check é obrigatório em produção);
- `CLERK_SECRET_KEY` **via** `SECRET_CLERK_SECRET_KEY=projects/.../versions/latest` — em produção o
  valor direto é recusado de propósito (`src/config/secrets.ts`);
- `STORAGE_DRIVER=gcs` + `GCS_BUCKET`, senão a varredura acha que o objeto não é endereçável e
  marca `unaddressable` em vez de apagar;
- `PUBLIC_API_ORIGIN` com a origem pública (https, não loopback) — o Job não gera link nenhum, mas
  a validação de produção é a mesma do serviço e recusa o boot sem ela.

O que o Job **não** precisa: `GENERATION_MODE=real` e as chaves de geração (Gemini/Recraft). Deixe
`GENERATION_MODE` no default `stub` — a varredura não gera imagem, e cada secret a menos é uma
superfície a menos.

```bash
PROJECT=nino-500817
REGION=southamerica-east1
RUNTIME_SA=381343582148-compute@developer.gserviceaccount.com
# A MESMA imagem do serviço no ar (digest, não tag — tag reescreve, digest não):
IMAGE=$(gcloud run services describe nino-api --project "$PROJECT" --region "$REGION" \
  --format='value(spec.template.spec.containers[0].image)')

gcloud run jobs create nino-storage-sweep --project "$PROJECT" --region "$REGION" \
  --image "$IMAGE" \
  --command node --args dist/ops/storage-sweep.js \
  --service-account "$RUNTIME_SA" \
  --set-cloudsql-instances "$PROJECT:$REGION:nino-pg" \
  --set-secrets "DATABASE_URL=DATABASE_URL:latest" \
  --set-env-vars "NODE_ENV=production,PUBLIC_API_ORIGIN=https://nino-api-42b3z7n7mq-rj.a.run.app,STORAGE_DRIVER=gcs,GCS_BUCKET=nino-assets,APP_CHECK_ENABLED=true,FIREBASE_PROJECT_ID=$PROJECT,SECRET_CLERK_SECRET_KEY=projects/$PROJECT/secrets/CLERK_SECRET_KEY/versions/latest,STORAGE_SWEEP_BATCH_SIZE=200,STORAGE_SWEEP_EXPIRY_BATCH_SIZE=50,STORAGE_SWEEP_MAX_ATTEMPTS=5" \
  --max-retries=0 \
  --task-timeout=15m
```

**`--max-retries=0` não é preferência, é requisito.** O script sai com código 1 quando alguma ref
desiste na passada, e o Cloud Run Job re-tenta task em falha (default 3): com retry ligado, cada
execução agendada vira quatro passadas, e o alarme come o próprio mecanismo de retry. A retentativa
correta é a próxima execução agendada — o backoff exponencial da fila já decide quando cada ref
volta a ser tentada.

#### Antes de agendar: uma execução manual, olhando o log

```bash
gcloud run jobs execute nino-storage-sweep --project "$PROJECT" --region "$REGION" --wait
gcloud logging read \
  'resource.type="cloud_run_job" AND resource.labels.job_name="nino-storage-sweep"' \
  --project "$PROJECT" --limit 50 --format='value(textPayload)'
```

A primeira execução real **apaga dado de usuário e não tem desfazer**. Rode o ensaio do Passo 0
imediatamente antes, para saber o que deve sair, e compare com o relatório da passada.

### Passo 2: agendar (Cloud Scheduler → Cloud Run Jobs API)

Scheduler não chama Job direto: ele bate na Admin API do Cloud Run com OAuth. Isso exige uma
identidade com permissão de disparar o Job.

```bash
SCHED_SA=nino-scheduler@$PROJECT.iam.gserviceaccount.com

gcloud iam service-accounts create nino-scheduler --project "$PROJECT" \
  --display-name "Dispara Cloud Run Jobs agendados"

# Permissão MÍNIMA: disparar este Job. Não dar run.admin, não reusar a SA de runtime.
gcloud run jobs add-iam-policy-binding nino-storage-sweep --project "$PROJECT" --region "$REGION" \
  --member "serviceAccount:$SCHED_SA" --role roles/run.invoker

gcloud scheduler jobs create http nino-storage-sweep-hourly --project "$PROJECT" \
  --location "$REGION" \
  --schedule "0 * * * *" --time-zone "Etc/UTC" \
  --uri "https://$REGION-run.googleapis.com/apis/run.googleapis.com/v1/namespaces/$PROJECT/jobs/nino-storage-sweep:run" \
  --http-method POST \
  --oauth-service-account-email "$SCHED_SA" \
  --attempt-deadline 30m
```

De hora em hora porque o lote é configurável e a varredura drena em vários lotes por passada: o
que não sair agora sai na próxima, e o backoff da fila decide a hora de cada ref.

### Passo 3: o código 1 precisa chegar a alguém

Igual ao saldo da Recraft: sem alerta, o sinal fica no log e não na caixa de entrada de ninguém.
Duas peças — uma métrica baseada em log e uma policy em cima dela:

```bash
gcloud logging metrics create storage_sweep_giveup --project "$PROJECT" \
  --description "Refs que desistiram numa passada da varredura (#392/#422)" \
  --log-filter='resource.type="cloud_run_job" AND resource.labels.job_name="nino-storage-sweep" AND severity>=ERROR'

# A policy em si vai por console ou por `gcloud alpha monitoring policies create --policy-from-file`,
# apontando para a métrica acima e para o MESMO canal de notificação do budget de Cloud Billing.
```

O gatilho certo é **qualquer** ocorrência (threshold > 0 numa janela de 1h): ref que esgotou
`STORAGE_SWEEP_MAX_ATTEMPTS` é objeto que deveria ter morrido e não morreu — é conformidade, não
ruído operacional.

### Checklist de pronto (#422)

- [ ] ensaio rodado e a lista conferida (Passo 0);
- [ ] `docker run` da imagem confirmando que `node dist/ops/storage-sweep.js --dry-run` sobe lá
      dentro — **isto ainda não foi verificado por ninguém** (a #459 verificou o artefato fora do
      container, não dentro dele);
- [ ] Job criado e uma execução manual com log lido;
- [ ] Scheduler criado e a primeira execução automática confirmada no log;
- [ ] alerta ligado no mesmo canal do budget.

> **Estado destes comandos:** a tabela de contexto foi MEDIDA no serviço no ar (2026-07-25). Os
> comandos de `jobs create`, `scheduler` e `logging metrics` **não foram executados** — foram
> escritos para serem copiados quando houver máquina/folga, e devem falhar barulhento se algo
> estiver errado. Confira a saída de cada um em vez de assumir sucesso.

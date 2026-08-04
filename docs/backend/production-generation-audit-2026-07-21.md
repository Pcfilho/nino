# Auditoria de produção do `/generation` — 2026-07-21

Auditoria retrospectiva da revisão Cloud Run `nino-api-00004-lzt`, aberta pela issue #193 após
`GENERATION_MODE=real` ter sido ativado fora do workflow de deploy. Nenhum valor de segredo foi
lido; a inspeção se limitou a configuração não sensível, nomes/referências de secrets, metadados
de imagem e o contexto-fonte preservado pelo Cloud Build.

## Conclusão

- O deploy da `00004` **não passou pelo GitHub Actions**. A revisão foi criada pelo cliente
  `gcloud`, por `paulo.dev.85@gmail.com`, e a imagem veio de um Cloud Build cujo source é um
  `storageSource` (tarball), sem `repoSource`, `gitSource` ou SHA Git registrado.
- Apesar da ausência de provenance nativa, o contexto que gerou a imagem pôde ser recuperado. Os
  690 arquivos rastreados presentes no tarball são byte a byte iguais ao commit
  `6124b7a700a4f244ac11cf8848f7296d6f1aa634`; não há arquivo extra nas entradas copiadas pelo
  Dockerfile (`apps/api`, `packages/shared` e manifests do monorepo). Os 24 rastreados ausentes são
  `.gitignore`s e links de skills, fora do build da API.
- O commit `6124b7a` contém os merges #124 (App Check, throttling e caps) e #158 (retry de QC
  contabilizado). Portanto, a imagem da `00004` **contém o gate de custo/segurança auditado**.
- A revisão configurou explicitamente `NODE_ENV=production` e `GENERATION_MODE=real`. Os knobs de
  App Check e limites não foram sobrescritos, então o código embarcado aplica os defaults:
  App Check ligado, 3 admissões por 60 s, 3 unidades/dia por sessão e 25 unidades/dia global.
- `FIREBASE_PROJECT_ID` não foi definido explicitamente. O Firebase Admin usa descoberta de projeto
  via Application Default Credentials/metadata do Cloud Run; se descoberta ou verificação falhar,
  o guard responde 401. A revisão é fail-closed, mas não deixa o project ID auditável no spec.
- A `00004` não recebe mais tráfego. Em 2026-07-21, 100% do serviço aponta para
  `nino-api-00008-c8h`, também com `NODE_ENV=production` e `GENERATION_MODE=real`.

## Cadeia de evidência da revisão `00004`

| Item | Valor observado |
| --- | --- |
| Revisão | `nino-api-00004-lzt` |
| Criada em | `2026-07-20T05:24:04Z` |
| Cliente / criador | `gcloud` / `paulo.dev.85@gmail.com` |
| Imagem imutável | `nino-api@sha256:e345f65325f5b2f76eb381eb97ad38f652e722d0733e9f3bc0ce87b8a4c76302` |
| Cloud Build | `620289b8-6fce-4015-82ea-6e5e33ada0f0` (`SUCCESS`) |
| Fonte do build | bucket `nino-500817_cloudbuild`, objeto `source/1784515507.612877-748d7f8e38764c44baf2cc7023911f5a.tgz` |
| Commit reconstruído | `6124b7a700a4f244ac11cf8848f7296d6f1aa634` |
| Comparação | 714 rastreados; 690 presentes e idênticos; 24 ausentes fora do build; 0 diferentes |
| Extras no `COPY` do Dockerfile | 0 |

O build foi criado às `2026-07-20T02:45:19Z`, publicou o digest acima e foi promovido à revisão
cerca de 2 h 39 min depois. O Artifact Registry informa SLSA build level `unknown`.

## Configuração efetiva da `00004`

O spec contém somente estes valores/configurações explícitos:

| Variável | Origem/valor seguro para auditoria |
| --- | --- |
| `NODE_ENV` | `production` |
| `GENERATION_MODE` | `real` |
| `DATABASE_URL` | Secret Manager `DATABASE_URL:latest` |
| `GOOGLE_API_KEY` | Secret Manager `GOOGLE_API_KEY:latest` |
| `RECRAFT_API_KEY` | Secret Manager `RECRAFT_API_KEY:latest` |
| `CLERK_SECRET_KEY` | Secret Manager `CLERK_SECRET_KEY:latest` |

Como as variáveis abaixo não aparecem no spec, os defaults do commit reconstruído são os valores
efetivos:

| Variável | Default efetivo |
| --- | --- |
| `APP_CHECK_ENABLED` | `true` |
| `GENERATION_THROTTLE_TTL_MS` | `60000` |
| `GENERATION_THROTTLE_LIMIT` | `3` |
| `GENERATION_DAILY_SESSION_LIMIT` | `3` |
| `GENERATION_DAILY_GLOBAL_LIMIT` | `25` |

O cap global usa `pg_advisory_xact_lock(117)` antes da leitura/inserção e o código do #158 debita
as unidades de geração/retry contra o mesmo cap. Não havia override manual desses limites.

## Estado atual verificado

O serviço aponta 100% para `nino-api-00008-c8h`, imagem
`nino-api@sha256:464c40516f0cba4c434dbd44459a83994b773cabb7beb43152e66ff8256461c1`.
O build `82b1d0e0-a006-404b-9076-c05e3bf5d175` também recebeu um tarball, sem SHA Git nativo. A
mesma comparação reconstruiu o commit `b5542596b6ba18f5820a361bfc11784f2caed0dd`: 963 de 988
arquivos rastreados presentes e idênticos, 25 ausentes fora do build, zero diferenças e zero
extras nas entradas do Dockerfile.

Isso torna as duas imagens retrospectivamente identificáveis, mas não corrige a provenance do
processo manual. O workflow `deploy-api.yml` já constrói tags imutáveis com `${{ github.sha }}` e
aplica explicitamente App Check/limites; ele deve substituir o caminho manual quando a infra/WIF
for habilitada conforme `docs/backend/DEPLOY.md`.

## Comandos reproduzíveis

```bash
gcloud run revisions describe nino-api-00004-lzt \
  --project nino-500817 --region southamerica-east1 --format=json
gcloud run services describe nino-api \
  --project nino-500817 --region southamerica-east1 --format=json
gcloud builds describe 620289b8-6fce-4015-82ea-6e5e33ada0f0 \
  --project nino-500817 --format=json
gcloud artifacts docker images describe \
  southamerica-east1-docker.pkg.dev/nino-500817/nino/nino-api@sha256:e345f65325f5b2f76eb381eb97ad38f652e722d0733e9f3bc0ce87b8a4c76302 \
  --project nino-500817 --format=json
```

Ao compartilhar a saída, manter allowlist para valores não sensíveis; de secrets, publicar apenas
nome e versão/referência, nunca conteúdo.

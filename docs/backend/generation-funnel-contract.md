# Contrato das rotas de geração (funil / onboarding v2)

> **Para quem mocka.** A Soleira (`apps/mobile`) está construindo as telas do funil contra mocks
> enquanto o backend não é conectado. Este documento é a **verdade medida** dessas rotas — cada
> afirmação está ancorada em `arquivo:linha` de `apps/api`. Se o código mudar e este doc não, o doc
> está errado: o código é a fonte, isto é o espelho.
>
> **Medido em** `main@7c7dda2` (2026-07-25). Dono: ALICERCE (`apps/api` + `packages/shared`).
> Tipos: [`packages/shared/src/contracts/generation.ts`](../../packages/shared/src/contracts/generation.ts).

A seção mais importante é a **[§7 — O que ainda NÃO existe](#7-o-que-ainda-não-existe)**. Mock
contra rota ou campo inexistente é pior que mock nenhum: a tela nasce parecendo pronta.

---

## 1. As duas rotas do funil

| Método | Rota | Sucesso | Guards |
| --- | --- | --- | --- |
| `POST` | `/generation` | **202** | `AppCheckGuard`, `GenerationThrottleGuard` |
| `GET` | `/generation/:id` | **200** | — (sem guard, sem auth) |

`generation.controller.ts:43` (enqueue) e `:67` (poll). O controller inteiro é `@Public()`
(`:33`) — o funil aha-first gera **antes** do signup.

Assimetria deliberada e útil para o mock: **o poll não tem App Check nem throttle**. Só o enqueue
é caro.

### 1.1 `POST /generation` — corpo

`enqueueGenerationSchema` (validado pelo `ZodValidationPipe` global):

```jsonc
{
  "photo": "data:image/jpeg;base64,…",   // obrigatório
  "style": "pixar",                       // default "pixar" — pixar|anime|aquarela|super-heroi
  "mode": "single",                       // default "single" — single|set
  "anonSessionId": "…",                   // ver a armadilha abaixo
  "petId": "uuid",                        // opcional; job anônimo é reclamado depois do signup
  "consent": {                            // OBRIGATÓRIO — sem consent não há captura (#116)
    "acceptedAt": "2026-07-25T12:00:00.000Z",
    "policyVersion": "draft-2026-07-19"
  }
}
```

**Armadilha nº 1 — `anonSessionId` é opcional no schema e obrigatório na prática.**
`generation-throttle.guard.ts:9-13`: sem usuário autenticado e sem `anonSessionId` no corpo, o
guard responde **400 `anonSessionId is required`** antes de qualquer validação Zod. Para o funil
anônimo (que é o caso normal do onboarding), trate `anonSessionId` como obrigatório.

**Resposta 202:**

```json
{ "jobId": "018f47e2-7d9a-7f21-a506-4b6be6f27abc", "status": "queued" }
```

Só esses dois campos (`generation.controller.ts:50`). O `status` vem sempre `queued`.

### 1.2 `GET /generation/:id` — o poll

Devolve `GenerationJobView` (`generation.controller.ts:71-82`). O mobile faz poll a cada 1,5 s até
`done`/`failed` — decisão de arquitetura: **poll, não SSE**.

```jsonc
{
  "id": "018f47e2-…",
  "status": "queued" | "processing" | "done" | "failed",
  "portraitUrl": "https://…" | null,     // URL V4 assinada, TTL 3600s em prod
  "portraits": [ { "expression": "heroi", "url": "https://…" } ] | null,  // só em mode=set
  "error": "generation_failed" | null,   // ver §4
  "identity": { … } | null,              // ver §2
  "stage": "reading" | "generating" | "cutting",   // AUSENTE quando não há estágio
  "requestId": "018f…"                   // presente APENAS quando status=failed
}
```

**Armadilha nº 2 — `stage` e `requestId` são omitidos, não `null`.** O controller usa spread
condicional (`:78-81`): quando não há estágio, a chave **não existe** no JSON. Mock que devolve
`"stage": null` está mentindo sobre a forma. `requestId` só aparece em `status=failed`.

**Armadilha nº 3 — `portraitUrl` expira.** Em produção é uma signed URL com
`GCS_SIGNED_URL_TTL_SECONDS=3600` (medido no Cloud Run). Não é um link permanente: cachear a URL
por mais de uma hora quebra. Refazer o poll gera uma URL nova.

---

## 2. `identity` — a identidade da vision (#333)

**Existe e está em produção.** O poll já devolve o campo (`generation.controller.ts:77`).

```json
"identity": {
  "species": "dog",
  "breedGuess": "vira-lata caramelo",
  "baseColor": "caramelo",
  "coatLength": "short",
  "earType": "floppy",
  "faceShape": "round",
  "confidence": 0.91
}
```

Regras **medidas** em `extractIdentity` (`generation.controller.ts:127-132`) — `identity` é `null`
em todos estes casos:

1. **`status !== 'done'`.** A guarda é `job.status === 'done' ? extractIdentity(…) : null` (`:77`).
   Enquanto está `queued`/`processing`, e também quando `failed`, `identity` é sempre `null`.
2. **A vision não detectou pet** — `petDetected: false`.
3. **Confiança abaixo do piso**: `confidence < 0.55` (`PET_CONFIDENCE_MIN`, `contracts/pet.ts:25`).
   O piso é conservador de propósito: não inventar pet.
4. **`species` nula** — sem `dog`/`cat` a identidade não serve para semear o pet, então vira `null`
   inteira.

Ou seja: **`identity` é tudo-ou-nada.** Não existe identidade parcial com `species: null`. Os
outros campos (`breedGuess`, `baseColor`, `coatLength`, `earType`, `faceShape`) **podem vir `null`
individualmente** mesmo com a identidade presente — a vision nem sempre preenche todos. Só
`species` e `confidence` são garantidos quando `identity !== null`.

Campos que a vision extrai mas o `GenerationJobView` **não** expõe: `pattern`, `markings`,
`eyeColor`, `distinguishingFeatures`, `traits`, `multiplePets`, `rejectionReason`. Estão em
`petSchema` (`contracts/pet.ts`) e são jogados fora na resposta. Se o funil precisar de algum,
é mudança de contrato — peça, não mocke.

---

## 3. Os DOIS 429 (o que a #344 vai renderizar)

Este é o ponto onde mock e realidade mais divergem. Existem **dois muros independentes, com corpos
diferentes**, e ambos respondem 429.

### 3.1 Cota (cap diário) — tem `code`

`generation.repository.ts:75-90`. Serializado no Postgres, janela **UTC** (vira à meia-noite UTC,
não à meia-noite de Brasília).

```json
{
  "statusCode": 429,
  "error": "Too Many Requests",
  "code": "generation_session_quota_exhausted",
  "bucket": "session",
  "limit": 200,
  "requestId": "018f…"
}
```

| `code` | `bucket` | Quando |
| --- | --- | --- |
| `generation_acquisition_quota_exhausted` | `acquisition` | Primeira geração da identidade — o balde protegido |
| `generation_regeneration_quota_exhausted` | `regeneration` | Já gerou antes; regeração nunca come a reserva de aquisição |
| `generation_session_quota_exhausted` | `session` | Cap por sessão anônima / usuário no dia |
| `generation_acquisition_quota_exhausted` | **`exempt`** | Segunda tentativa guiada bateu o teto **global** (#361) |

**O par `code`/`bucket` pode parecer desencontrado no caso `exempt`, e é deliberado.** A segunda
tentativa guiada após rating negativo (§10.6 da spec) é **isenta do contador de regeração** — o erro
foi nosso, e cobrar cota puniria quem já recebeu um resultado ruim. Ela continua sujeita ao teto
GLOBAL, que é o freio de dinheiro. Quando bate nele, o `bucket` diz `exempt` (a verdade sobre qual
cerca era) e o `code` reaproveita o de aquisição (a verdade sobre o que o usuário deve ler: "estamos
no limite de hoje"). **Continue discriminando por `code`, como manda o §3.3** — nenhum código novo
foi introduzido, então nada quebra em cliente já publicado.

A isenção é concedida **pelo servidor**, a partir do rating negativo já gravado. Não existe, e não
vai existir, parâmetro de requisição que a peça: isso seria bypass gratuito do teto.

**Esperar não resolve** — só vira no dia seguinte (UTC).

### 3.2 Rate-limit (burst) — NÃO tem `code`

`@nestjs/throttler`, throttler nomeado `generation`. O `GenerationThrottleGuard` **não** sobrescreve
`throwThrottlingException`, então o corpo é o default, normalizado pelo
`generation-exception.filter.ts:70-76`:

```json
{
  "statusCode": 429,
  "message": "ThrottlerException: Too Many Requests",
  "requestId": "018f…"
}
```

Sem `code`, sem `bucket`, sem `limit`. **Esperar resolve**, e o header diz quanto:
**`Retry-After-generation`** (segundos) — com o sufixo do throttler nomeado, **não** o
`Retry-After` padrão (`throttler.guard.js:117-121`).

> Contraste com o Dr. Pet: lá o `chat-throttle.guard.ts:12-22` **sobrescreve** o corpo e emite um
> `code`. A geração não faz isso. Não copie o padrão do Dr. Pet para a geração.

### 3.3 Como distinguir

Use o helper compartilhado — o discriminador é a presença de `code`:

```ts
import { classifyGenerationTooManyRequests } from '@nino/shared';

const verdict = classifyGenerationTooManyRequests(body);
// { kind: 'quota', body: { code, bucket, limit, … } }
// { kind: 'rate-limit', body: { message, … } }
// null  → formato desconhecido: cair no degradado genérico, não adivinhar
```

### 3.4 Limites REAIS em produção (≠ defaults do código)

Medido no Cloud Run (revisão viva, 2026-07-25). Os defaults de `env.ts` são bem mais apertados —
**não mocke os defaults**:

| Env | Default no código | **Produção hoje** |
| --- | --- | --- |
| `GENERATION_THROTTLE_LIMIT` / `TTL_MS` | 3 / 60 000 | **3 / 60 000** |
| `GENERATION_DAILY_SESSION_LIMIT` | 3 | **200** |
| `GENERATION_DAILY_GLOBAL_LIMIT` | 25 | **200** |
| `GENERATION_DAILY_ACQUISITION_RESERVE` | 15 | **15** |
| `GENERATION_DAILY_REGENERATION_LIMIT` | 10 | **10** |

Consequência prática: hoje, em produção, o muro que o usuário realmente bate primeiro é o
**rate-limit de 3/min**, não a cota diária. O 429 mais provável é o **sem `code`**.

### 3.5 Atalho de teste: forçar cada 429 (#510)

Antes da #510, a ÚNICA forma de ver qualquer um destes estados na UI era esgotar cota de
verdade — e mesmo assim sem controlar QUAL dos 429 saía (o comentário histórico em
`maestro/flows/cota-degradada.yaml` documenta a dependência de timing que isso criava). Este
atalho força cada formato deterministicamente, sem enfileirar job nem gastar geração paga.

**Trava, não conveniência.** Precisa das DUAS condições:

1. `GENERATION_TEST_HOOKS_ENABLED=true` (`config/env.ts`) — default `false`, e o `superRefine`
   recusa o BOOT se vier `true` com `NODE_ENV=production` (mesmo padrão do bypass de dev do
   Clerk/App Check).
2. Header `X-Nino-Force-Throttle` no `POST /generation`, com um dos quatro valores:
   `burst | session | acquisition | regeneration`.

Com a env desligada (produção sempre, e o default de qualquer ambiente que não configurou nada de
propósito), o header é **ignorado por completo** — `generation-force-throttle.guard.ts` nem lê
`request.headers` antes de checar a env, então não há diferença nenhuma entre mandar o header e
não mandar.

Os corpos forçados são a MESMA constante (`GENERATION_FORCED_THROTTLE_BODIES`, `@nino/shared`) que
os testes dos dois lados (API e mobile) importam — byte a byte os formatos de §3.1/§3.2:

| `X-Nino-Force-Throttle` | Formato | `code` | `bucket` |
| --- | --- | --- | --- |
| `burst` | rate-limit (§3.2), com `Retry-After-generation: 60` | — | — |
| `session` | cota (§3.1) | `generation_session_quota_exhausted` | `session` |
| `acquisition` | cota (§3.1) | `generation_acquisition_quota_exhausted` | `acquisition` |
| `regeneration` | cota (§3.1) | `generation_regeneration_quota_exhausted` | `regeneration` |

Quatro valores, não três: a issue original sugeria `burst\|session\|quota`, mas como o mobile
distingue `quota-acquisition` de `quota-regeneration` (`generationErrors.ts`), separar os dois
deixa a cerca provar as QUATRO classificações em vez de travar a de regeneração fora do alcance
do atalho. As **formas** no wire continuam sendo só três (rate-limit e cota, que aqui aparece com
dois `code` possíveis) — nada nesta tabela introduz um formato novo.

---

## 4. `job.error` — o conjunto que pode chegar ao cliente

`generation.service.ts:205` é o único ponto do código que grava o campo, e a lista abaixo é
fechada **para o que um cliente consegue observar**.

A ressalva importa e não é formalidade: existe um código que aquele write site pode gravar e que
**não** está nesta lista nem no enum — `account_deleted`, lançado quando a conta é excluída no meio
da geração (`generation.service.ts:179`, quando o lock de persistência recusa o resultado). Ele é
estado terminal **interno**: a conta deixou de existir, então nenhum cliente autenticado consegue
pollar esse job. Ficou fora do enum de propósito — pôr no contrato um código que a tela nunca vai
receber obriga a tratar um fantasma. Se algum dia ele puder chegar ao cliente, entra na lista.

Divide-se em dois grupos, e a divisão é a que a tela precisa fazer:

**A foto é a causa — o usuário resolve tirando outra** (`isGenerationGuardErrorCode()`):

| `error` | Significa | O que o Nino pede na 2ª tentativa (#342) |
| --- | --- | --- |
| `guard_no_pet` | Não há pet nenhum na foto | "não vi nenhum bichinho aqui" |
| `guard_human_subject` | O sujeito é uma pessoa | "essa é você! quero seu pet" |
| `guard_multiple_pets` | Mais de um pet no quadro | "tem mais de um — me manda um só" |
| `guard_pet_not_identifiable` | Há um pet, mas borrado/escuro/pequeno/encoberto | "chega mais perto, com mais luz" |

**A causa é nossa — pedir outra foto não ajuda:**

| `error` | Significa |
| --- | --- |
| `qc_invalid_schema` | O QC rejeitou o resultado: schema inválido |
| `qc_empty_image` | Imagem vazia / data-url inválida |
| `qc_invalid_dimensions` | Abaixo de `GENERATION_QC_MIN_DIMENSION` (256 em prod) |
| `qc_missing_alpha` | Cutout falhou — sem transparência |
| `qc_retry_budget_exhausted` | QC falhou e não havia orçamento para a segunda tentativa |
| `generation_failed` | **Balde.** Falha de provider, rede, bug — todo o resto |

Tipado em `@nino/shared` como `GENERATION_JOB_ERROR_CODES`, com dois helpers:
`asGenerationJobErrorCode()` (narrowing; o campo segue `string` no wire de propósito, para que um
código novo não quebre um cliente já publicado) e `isGenerationGuardErrorCode()` — **use o segundo
para escolher entre os dois discursos, em vez de listar códigos na tela.**

> **Mudou em 2026-07-25.** Antes desta data, "não achei pet na foto" chegava como
> `generation_failed`, indistinguível de um provider ter caído, e os rótulos `guard_*` existiam só
> na telemetria. Agora a classificação é feita uma única vez (`pipeline/pet.schema.ts`,
> `classifyPetNotDetected`) e alimenta telemetria **e** wire com o mesmo vocabulário. A razão crua
> que o provider devolve continua **sem** cruzar o wire: só os quatro literais estáveis saem.

---

## 5. Os outros erros

| Status | Quando | Corpo |
| --- | --- | --- |
| **401** | Sem header `X-Firebase-AppCheck`, ou token inválido (`app-check.guard.ts:23,35`) | `{ statusCode: 401, message: "valid App Check token required" \| "invalid App Check token", error: "Unauthorized", requestId }` |
| **400** | Sem `anonSessionId` e sem usuário (`generation-throttle.guard.ts:11`) | `{ statusCode: 400, message: "anonSessionId is required", error: "Bad Request", requestId }` |
| **400** | Corpo reprovado no Zod (ex.: sem `consent`) | `{ statusCode: 400, message: "Validation failed", errors: [...], requestId }` |
| **400** | Foto ilegível (#393) | `{ statusCode: 400, message: "photo inválida: não foi possível ler a imagem enviada", error: "Bad Request", requestId }` |
| **404** | Poll de job inexistente (`generation.controller.ts:70`) | `{ statusCode: 404, message: "job not found", error: "Not Found", requestId }` |
| **500** | Qualquer erro interno | `{ statusCode: 500, message: "Internal server error", requestId }` — a mensagem real **nunca** vaza (`generation-exception.filter.ts:22-25`) |

**`requestId` está em TODO corpo de erro dessas rotas**, sempre — o filtro o injeta e gera um se
não houver (`generation-exception.filter.ts:76` + `request-id.ts:23-31`). É o que correlaciona uma
falha do usuário com o log do servidor. O schema compartilhado o marca `.optional()`, o que é mais
frouxo que a realidade; pode contar com ele presente.

**Ordem dos muros no enqueue** (importa para reproduzir o cenário certo):
`401 App Check` → `400 anonSessionId` → `429 rate-limit` → `400 Zod` → `429 cota` → `202`.

---

## 6. Estados do job (a máquina que a tela renderiza)

```
queued ──> processing ──> done
   │            │
   └────────────┴───────> failed
```

`stage` refina `processing` e é o que dá texto honesto à espera:

| `stage` | O que está acontecendo |
| --- | --- |
| `reading` | Vision lendo a foto (é aqui que a identidade nasce) |
| `generating` | Nano Banana Pro desenhando |
| `cutting` | Recraft recortando o fundo |

Em `done` e `failed`, `stage` é `null` no banco e, portanto, **omitido** do JSON.

---

## 6.0 A foto é NORMALIZADA no servidor (#393)

**Os bytes que o servidor guarda não são os bytes que o app envia.** Antes do primeiro `put`, a
foto original passa por sanitização: a orientação declarada no EXIF é aplicada aos **pixels** e
todos os metadados são descartados — EXIF carrega a geolocalização da casa do tutor, e ela não
pode chegar ao bucket.

O que isso muda para o app:

- **Não reencode nem gire a foto antes de enviar** para "ajudar". A rotação é feita uma vez, no
  servidor; girar antes gera rotação dupla.
- **Formato:** PNG e WebP saem no mesmo formato; JPEG, HEIC, TIFF e GIF saem como JPEG. HEIC de
  iPhone é aceito (o servidor decodifica).
- **Novo erro possível:** foto que o servidor não consegue decodificar vira **400** (a mensagem
  está na tabela do §5), não 500 e não job falhado. É falha de envio, não de geração — a tela
  certa é "não consegui ler essa foto, tenta outra", e ela acontece ANTES de existir job.

---

## 6.1 `POST /onboarding/signup-mini-set` — reclamar a geração anônima (#366)

**Existe desde 2026-07-25.** Autenticada (Clerk), `202`, throttle de 10/min. Chame **uma vez**,
logo depois do signup — e, desde a #522, **depois do seed do pet**: a ordem decide se o presente de
signup sai ou não. Ver §6.2.

```jsonc
// corpo — o campo é opcional, mas MANDE quando houver sessão anônima
{ "anonSessionId": "0198f0…" }   // aceita string, null ou corpo vazio ({} ou nenhum)
```

```jsonc
// 202
{ "enqueued": 1, "alreadyEvaluated": false, "reclaimed": 2 }
```

| campo | significa |
| --- | --- |
| `reclaimed` | jobs anônimos amarrados à conta agora. **`0` é normal e não é erro** — quem já tinha conta, ou entrou por convite, não tem sessão anônima |
| `enqueued` | mini-sets enfileirados |
| `alreadyEvaluated` | `true` = o presente de signup **já foi entregue** numa chamada anterior; nada novo será enfileirado, agora ou depois |

**Por que mandar o `anonSessionId` importa.** O funil aha-first gera ANTES do signup, e o job nasce
sem dono. Sem o reclaim ele fica órfão para sempre: o mini-set não sai (silenciosamente) e a
retenção trata a geração de um usuário convertido como anônima, com prazo de 30 dias.

### O gancho deixou de ser one-shot no vazio (#457, 2026-07-25)

> **Se você leu este doc antes de 2026-07-25, releia daqui.** A regra anterior dizia que a primeira
> chamada queimava o presente mesmo sem entregar nada. **Não é mais verdade**, e um mock feito
> contra a regra antiga está mentindo.

A marca de "já avaliado" agora só é gasta quando a chamada **realmente enfileira** alguma coisa.
Chamada que devolve `enqueued: 0` não queima nada: o presente continua disponível.

Isso existe porque o passo de signup chama esta rota no exato instante em que o tutor **ainda não
tem pet com avatar** — o pet nasce depois, no mesmo fluxo. Antes, o presente evaporava ali, em
silêncio, e nunca mais saía.

Os dois estados que o app precisa distinguir:

| resposta | significa | o que o app faz |
| --- | --- | --- |
| `enqueued: 0, alreadyEvaluated: false` | **ainda não avaliado.** Nada foi enfileirado desta vez (sem pet com avatar, sem geração original consentida, ou cota do dia estourada). O presente **continua de pé** | pode chamar de novo mais tarde — depois de o pet ganhar avatar, ou no próximo uso do app. **Não fique em laço**: use `reason` (abaixo) para decidir SE vale a pena tentar de novo |
| `enqueued: 0, alreadyEvaluated: true` | **acabou.** O presente já saiu antes | não chame mais |
| `enqueued: N > 0` | presente entregue agora | acompanhe os jobs |

### `reason` — por que deu zero (#494, fechada em 2026-07-26)

Só existe junto de `enqueued: 0, alreadyEvaluated: false` — é a chave que faltava para "tenta
depois" e "nunca vai sair" pararem de chegar iguais. **Ausente**, não `null`, nas outras
combinações (mesmo padrão de `stage`/`requestId` no poll, §1.2). Os quatro literais, o que cada um
significa e o que o app deveria fazer com ele:

| `reason` | de onde sai (`generation.repository.ts`, `createSignupMiniSetsWithinDailyLimits`) | o que fazer |
| --- | --- | --- |
| `no_eligible_pet` | tutor ainda não tem pet vivo com `avatarUri` | tenta de novo depois que o pet ganhar avatar |
| `no_consented_source` | nenhuma geração original `done`/`single` com consentimento para usar de base | **nunca vai sair por este caminho** — não insiste |
| `daily_quota` | cota do dia estourada (`break` no teto, `pg_advisory_xact_lock(117)`) | tenta de novo amanhã (UTC) |
| `already_delivered` | o(s) pet(s) elegível(is) já têm um mini-set (`mode='set'`, `generationUnits=3`) | não tenta mais |

Quando mais de um pet do mesmo tutor cai em motivos diferentes NA MESMA chamada, `daily_quota`
vence sobre os outros três — é o único em que "espera e tenta de novo" ainda funciona. Tipado como
`SignupMiniSetSkipReason` em `@nino/shared` (`contracts/generation.ts`).

Mandar o `anonSessionId` na primeira chamada continua sendo o certo: o reclaim é sensível ao tempo
(janela de 30 dias) e não há outra rota que o exponha.

O reclaim roda **antes** da cerca de "já avaliado" de propósito: amarrar a geração à conta é o que
dá ao titular o direito de pedir a exclusão dela, e isso não pode depender de ter sobrado
orçamento de mini-set no dia. Repetir a chamada é inofensivo — uma sessão só é reclamada uma vez, e
só dentro da janela de `ANONYMOUS_GENERATION_RETENTION_DAYS` (30 dias).

---

## 6.2 O cartoon vira o retrato do pet (#522, 2026-07-25)

> **Se você leu este doc antes de 2026-07-25, leia esta seção inteira.** Ela muda o que
> `PetProfile.avatarUri` significa **e** exige uma chamada nova do cliente no funil.

### O defeito que ela fecha

O tutor gerava o cartoon anônimo, criava a conta, e o pet nascia **sem retrato**: o RG PET mostrava
o mascote e "RG e cards do pet" ficava inutilizável. O app promete "guardei o cartoon aqui pra você"
para pedir a conta, e quem fazia o que o app pediu era justamente quem perdia o cartoon.

### O que o servidor faz agora

`pets.avatar_uri` passa a ser preenchido pelo servidor com o retrato da geração anônima reclamada.
A adoção acontece nos **dois** pontos, e é idempotente nos dois:

| ponto | cobre |
| --- | --- |
| `POST /pets` (criação) | o reclaim já rodou antes de o pet existir (retorno da #439) |
| `POST /onboarding/signup-mini-set` (logo após o reclaim) | o pet já existe quando o reclaim chega (funil) |

Regras, todas decididas no servidor:

- **Só pet sem avatar.** Avatar que o tutor escolheu nunca é sobrescrito.
- **O job MAIS RECENTE da sessão anônima.** Quem gerou duas vezes antes de criar conta fica com o
  último cartoon — o mesmo que estava na tela quando o app pediu a conta, e o mesmo job de onde saiu
  a `species` do pet.
- **Só geração de sessão anônima** (`anon_session_id` presente, `pet_id` ainda nulo, `status: done`,
  `mode: single`). Geração feita já com conta já nasce amarrada ao pet.
- A adoção **amarra o job ao pet**. É isso que tira o cartoon da varredura que apaga geração anônima
  vencida — sem ela, o cartoon "guardado" some em 30 dias.

### `avatarUri` agora é URL de ENTREGA, com TTL

O que fica **gravado** é a referência durável (`gs://…`). O que sai em `PetProfile.avatarUri` (e em
`photoUri`, e no cartão público) é uma **URL assinada** com TTL de `GCS_SIGNED_URL_TTL_SECONDS`
(**1 h** por padrão). Consequências para o cliente:

- **Renderize direto, não guarde para sempre.** Persistir essa URL em disco e reusá-la dias depois
  entrega imagem quebrada. Ela é revalidada a cada leitura do perfil.
- **Não use `avatarUri` como identidade** (chave de cache, comparação de igualdade): ela muda a cada
  leitura, porque a assinatura muda.
- **Devolver a URL num `PATCH` é seguro.** `PetProfileScreen` reenvia o perfil inteiro no save; o
  servidor reconverte a URL assinada para a referência durável antes de gravar. Você não precisa
  limpar o campo.
- Avatar que **não** é nosso (URL digitada pelo tutor) passa intacto nos dois sentidos.

### O que o CLIENTE precisa fazer — e hoje não faz

**Medido em `main` em 2026-07-25:** `/onboarding/signup-mini-set` só é chamada em
`app/anon-home.tsx` (via `lib/postSignupClaim.ts`). **O funil padrão — `app/capture.tsx`: signup →
seed do pet → `/nino-interview` — nunca a chama.** Nesse caminho, hoje, o reclaim não acontece: as
gerações do funil ficam com `requested_by` nulo, ou seja **sem dono**, e a retenção anônima as apaga
em 30 dias.

O funil precisa chamar a rota. **Ordem exigida: DEPOIS do seed do pet**, e a chamada acontece
mesmo se o seed falhar:

```
signup → POST /pets (seed) → POST /onboarding/signup-mini-set { anonSessionId }
```

Por que depois, e não antes: a elegibilidade do presente de signup é `avatar_uri is not null`.
Chamando **depois** do seed, a mesma requisição adota o retrato e **então** avalia o presente — o
pet já está elegível e o mini-set (#499) sai. Chamando **antes**, o retrato ainda é adotado (pelo
`POST /pets`), mas a avaliação do presente já passou por um tutor sem pet e devolve `enqueued: 0`.
Nos dois casos o retrato aparece; só no primeiro o presente também.

### O que esta seção NÃO resolve

- **O presente no caminho da `anon-home`.** Lá o reclaim roda antes de o pet existir, por desenho
  (#439), então a avaliação do presente continua caindo em `enqueued: 0`. O retrato aparece; o
  mini-set não. Quem fecha isso é a **#499** — não existe hoje uma segunda chamada que volte para
  buscar o presente.
- **Pets que já nasceram sem retrato.** A adoção só roda em criação de pet e em reclaim; contas já
  quebradas não se curam sozinhas.

---

## 7. O que ainda NÃO existe

Nada nesta seção deve ser mockado como se existisse.

1. **Upload assinado de foto.** O comentário do schema diz "data-url base64 OU storage key (signed
   upload)", mas **não há rota que devolva uma URL de upload ao cliente**. O `getSignedUrl` de
   `cloud-storage.ts:45` é só para **entrega** (leitura). O `resolvePhoto`
   (`pipeline.generator.ts:262-280`) aceita data-url, chave que o driver já possui, ou URL http(s)
   — nenhuma delas obtenível pelo app hoje. **Na prática o mobile só pode enviar data-url base64.**
2. **Cancelar um job.** Não existe `DELETE`/`POST :id/cancel`. Uma vez enfileirado, roda.
3. **Cancelar o descarte da foto original.** Ela é apagada assim que a geração conclui, e o que
   falhar tem no máximo 7 dias (`GENERATION_INPUT_RETENTION_DAYS`). Não há como pedir para manter.
5. ~~**Consumo de `identity` pelo mobile.**~~ **Fechado pela #341.** `useGeneration.ts` devolve
   `identity` (com a guarda `status === 'done'` repetida no consumidor), e `/capture` o escreve no
   `useOnboardingStore` como `visionIdentity` (que deriva `species`) — é assim que a espécie chega
   ao seed do pet sem nunca ser perguntada ao tutor. Regras do §2 cobertas por
   `apps/mobile/src/hooks/useGeneration.identity.test.ts`.
6. **`code` no 429 de rate-limit.** Ao contrário do Dr. Pet, o burst da geração não emite código
   estável. Discrimine por ausência de `code` (§3.3), não invente um.

---

## 8. Erros que um mock honesto precisa reproduzir

Checklist para as telas do funil:

- [ ] `queued` → `processing`(`reading`) → `processing`(`generating`) → `processing`(`cutting`) → `done`
- [ ] `done` **com** `identity` preenchida (caminho feliz do onboarding v2)
- [ ] `done` **sem** `identity` (`null`) — vision com confiança < 0,55; a tela não pode assumir identidade
- [ ] `failed` com `error: "guard_no_pet"` ⟵ **"sem pet na foto" tem código próprio desde a #410.**
      Mockar isto como `generation_failed` faz a tela oferecer "tente de novo" quando a saída certa
      é "tira outra foto" — use `isGenerationGuardErrorCode()`, não uma lista na tela
- [ ] `failed` com `error: "generation_failed"` + `requestId` presente (o balde: provider, rede, bug)
- [ ] `failed` com `error: "qc_missing_alpha"` (falha técnica, retry faz sentido)
- [ ] 429 **rate-limit** (sem `code`, com `Retry-After-generation`) ⟵ o mais provável em produção
- [ ] 429 **cota** (`code` + `bucket` + `limit`)
- [ ] 401 App Check
- [ ] 400 `anonSessionId is required`
- [ ] 400 foto ilegível (arquivo corrompido / formato que o servidor não decodifica)
- [ ] `portraitUrl` expirado (signed URL de 1 h)

---

## 9. Como exercitar de verdade

Produção exige App Check e não aceita bypass (`NODE_ENV=production` desliga o
`APP_CHECK_DEV_BYPASS_TOKEN`, `app-check.guard.ts:27`), então hoje só um device real fecha o
circuito. É exatamente o problema da **#401**. Localmente:

```bash
docker compose up -d
pnpm api db:migrate && pnpm api db:seed
pnpm api dev     # APP_CHECK_ENABLED=false ou APP_CHECK_DEV_BYPASS_TOKEN em .env
```

Com `GENERATION_MODE=stub` o pipeline não chama provider pago. O que o stub entrega, **medido**
(`generator.port.ts:51-63`, com a exceção explícita do QC em `generation-qc.ts:33`):

- chega a `done` de verdade, passando por `queued` → `processing` → `done`;
- devolve `identity` com **apenas** `species: "dog"` e `confidence: 1` — todos os outros campos
  vêm `null`. Serve para exercitar o caminho "tem identidade", não para testar a renderização de
  raça/cor;
- devolve `portraitUrl: "stub://portrait/<style>/heroi.png"` — **protocolo próprio, não uma imagem
  renderizável**. O stub exercita a máquina de estados, não o pixel.

Ou seja: o stub cobre os estados de §8 que dependem de status/identidade, mas **não** cobre nada
que dependa da imagem real nem do comportamento da vision (que é justamente onde mora o risco de
likeness). Testar likeness continua exigindo `GENERATION_MODE=real`.

Para os 429 especificamente, não esgote cota — ligue o atalho da §3.5:

```bash
GENERATION_TEST_HOOKS_ENABLED=true pnpm api dev

curl -i -X POST http://localhost:8080/generation \
  -H 'Content-Type: application/json' \
  -H 'X-Nino-Force-Throttle: session' \
  -d '{"photo":"data:image/jpeg;base64,AAAA","anonSessionId":"s1","consent":{"acceptedAt":"2026-07-19T12:00:00.000Z","policyVersion":"draft-2026-07-19"}}'
```

Determinístico, não gasta geração, e os quatro valores (`burst`/`session`/`acquisition`/
`regeneration`) cobrem os quatro baldes que `generationErrors.ts` distingue — sem depender de
timing entre o throttle (60s) e a cota de sessão.

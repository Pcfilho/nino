# Smoke da geração — exercitar o pipeline sem device (#401)

> **O problema que isto resolve.** O selo "vale instalar" de um build era o Paulo tocando o botão
> num telefone. App Check tranca produção a devices reais com App Attest, não há staging, e por isso
> **toda** verificação da geração caía nele. Este documento descreve o comando que substitui aquele
> toque.

```bash
pnpm api generation:smoke
```

Sucesso é impresso como `SMOKE VERDE`; qualquer falha sai como `SMOKE VERMELHO` com exit code 1.

---

## 1. O que o smoke afirma (e por que não basta um 202)

Um `202 Accepted` prova só que a fila aceitou o trabalho. Até `status: "done"` é fraco: o gerador
**stub** também chega a `done`. O smoke só fica verde quando o **byte** existe:

| Asserção | Por que ela está aqui |
| --- | --- |
| `identity.species` presente | Prova que a **vision** rodou de verdade — sem isso, o `done` poderia vir de um caminho que nem leu a foto |
| `portraitUrl` não é `stub://` | Pega a classe #330/#352: pipeline pago desligado sem ninguém notar |
| Bytes decodificam como imagem | Pega retrato vazio/corrompido |
| Dimensão ≥ `SMOKE_MIN_DIMENSION` (256) | Espelha o `GENERATION_QC_MIN_DIMENSION` de produção |
| Tem canal alpha | Prova que o **cutout do Recraft** rodou |
| Alpha tem frente **e** transparência | Pega imagem toda opaca (fundo não recortado) ou toda transparente |

Em `SMOKE_MODE=set`, cada expressão do conjunto passa pelas mesmas asserções.

## 2. Configuração

| Env | Default | Para quê |
| --- | --- | --- |
| `SMOKE_API_ORIGIN` | `http://localhost:8080` | Contra quem rodar |
| `SMOKE_PHOTO` | `gs://nino-assets/smoke/pet-fixture.jpg` | Caminho local, `gs://…` ou `https://…` |
| `SMOKE_APP_CHECK_TOKEN` | — | Header `X-Firebase-AppCheck` |
| `SMOKE_STYLE` | `pixar` | `pixar` · `anime` · `aquarela` · `super-heroi` |
| `SMOKE_MODE` | `single` | `single` · `set` |
| `SMOKE_TIMEOUT_MS` | `300000` | O pipeline real é lento |
| `SMOKE_MIN_DIMENSION` | `256` | Piso de dimensão |

## 3. O único passo humano que sobra: o fixture

**A vision precisa enxergar um pet real.** Nenhuma imagem sintética passa pelo guard — se passasse,
o smoke não estaria testando a coisa certa. Então existe exatamente **um** setup manual, feito
**uma vez**, não a cada build:

```bash
gcloud storage cp <uma-foto-de-pet.jpg> gs://nino-assets/smoke/pet-fixture.jpg
```

Ela mora no GCS, e não no repo, por dois motivos: não carregar a foto de alguém no histórico do git,
e garantir que todos os agentes rodem contra **exatamente a mesma entrada** (uma foto diferente por
máquina tornaria o resultado incomparável).

Se o fixture não existir, o smoke falha dizendo o comando acima — não com um stack trace.

> Escolha a foto como um usuário real escolheria: **um** pet, nítido, rosto visível. Foto ruim faz o
> smoke falhar com um código `guard_*` — e essa falha aponta o dedo para o **fixture**, não para o
> pipeline (ver [contrato §4](./generation-funnel-contract.md#4-joberror--o-conjunto-exaustivo)).

## 4. Lane A — local, pipeline real (a recomendada)

Roda o pipeline pago inteiro na sua máquina, sem device. O truque que a torna possível:
`GENERATION_MODE=real` **exige** App Check ligado (`env.ts`), mas o bypass de desenvolvimento é
aceito sempre que `NODE_ENV !== 'production'` (`app-check.guard.ts:27`). Então App Check fica
**ligado** e o smoke apresenta o token de bypass.

**Segredos nunca vão para o disco.** O app resolve as referências `SECRET_*` no boot via Secret
Manager usando o seu ADC (`config/secrets.ts`) — as chaves não são copiadas para o `.env`.

```bash
# 1. Postgres + fake-gcs
docker compose up -d

# 2. apps/api/.env  (a partir do .env.example)
#    NODE_ENV=development
#    GENERATION_MODE=real
#    APP_CHECK_ENABLED=true
#    APP_CHECK_DEV_BYPASS_TOKEN=<valor aleatório com NO MÍNIMO 32 caracteres>
#    SECRET_GOOGLE_API_KEY=projects/nino-500817/secrets/GOOGLE_API_KEY/versions/latest
#    SECRET_RECRAFT_API_KEY=projects/nino-500817/secrets/RECRAFT_API_KEY/versions/latest
gcloud auth application-default login   # uma vez, com a conta que tem secretAccessor

# 3. Schema + servidor
pnpm api db:migrate && pnpm api db:seed
pnpm api dev

# 4. Em outro terminal
SMOKE_APP_CHECK_TOKEN=<o mesmo valor do bypass> pnpm api generation:smoke
```

⚠️ **Isto gasta dinheiro de verdade.** Uma geração `single` custa cerca de US$ 0,18 (vision + Nano
Banana Pro + cutout Recraft, pelos valores de `GENERATION_*_COST_USD` em produção). `SMOKE_MODE=set`
multiplica por cinco. É barato para um gate por build, e caro se rodar em loop.

## 5. Lane B — contra produção

```bash
SMOKE_API_ORIGIN=https://nino-api-381343582148.southamerica-east1.run.app \
  pnpm api generation:smoke
```

**Falha com 401 por design.** Produção é `NODE_ENV=production`, e ali o bypass de App Check é
recusado (`app-check.guard.ts:27`): só um token de App Attest de aparelho físico passa. Isto **não é
um bug do smoke** — é exatamente o muro que a #401 descreve. Use esta lane para confirmar que o muro
continua de pé, não para validar o pipeline.

Para um smoke real contra um ambiente remoto seria preciso um segundo serviço Cloud Run
(`nino-api-preview`, `APP_CHECK_ENABLED=false`) — a opção (b) da #401, **ainda não construída**.

## 6. Lane C — modo stub (sem custo)

Com a API em `GENERATION_MODE=stub`, o smoke **falha de propósito**:

```
SMOKE VERMELHO
  retrato herói: a API respondeu com o gerador STUB (stub://portrait/pixar/heroi.png).
  O smoke existe para exercitar o pipeline pago — suba a API com GENERATION_MODE=real.
```

Isso é a asserção anti-#352 funcionando: um pipeline que não está realmente ligado **não** consegue
tirar um verde do smoke. Útil para verificar o próprio smoke sem gastar nada.

## 7. Como ler as falhas

| Saída | Significado |
| --- | --- |
| `enqueue 401` | App Check recusou — sem token, token errado, ou lane B contra produção |
| `enqueue 429` com `code` | Cota diária estourada; vira à meia-noite **UTC** |
| `enqueue 429` sem `code` | Burst de 3/min por identidade; espere e repita |
| `job … falhou: error=guard_*` | **A foto é o problema, não o pipeline.** Troque o fixture (um pet só, nítido, bem iluminado) |
| `job … falhou: error=generation_failed` | Falha de provider/rede/bug — o servidor, não o fixture |
| `error=qc_missing_alpha` | Cutout do Recraft não entregou transparência |
| `error=qc_retry_budget_exhausted` | QC falhou e não havia orçamento para a segunda tentativa |
| `sem identity.species` | Chegou a `done` sem a vision produzir identidade |
| `respondeu com o gerador STUB` | A API não está em `GENERATION_MODE=real` |
| `timeout … sem chegar a done/failed` | Pipeline travado ou provider muito lento |

## 8. O que já foi verificado de verdade (2026-07-25)

Distinguindo o que foi **executado** do que é só desenho — este doc não vale mais que o próximo se
essa linha ficar borrada:

| Caminho | Estado |
| --- | --- |
| Enqueue → poll → asserção de identidade, contra API local | ✅ executado |
| Rejeição do gerador stub (a asserção anti-#352) | ✅ executado — vermelho, exit 1 |
| Lane B contra produção → 401 de App Check | ✅ executado — vermelho, exit 1, com a mensagem que explica o porquê |
| **Verde real (pipeline pago de ponta a ponta)** | ❌ **nunca executado** — falta o fixture (§3) |

A última linha é a que importa: **o smoke ainda não ficou verde nenhuma vez**, porque não existe
foto de pet no bucket. Todas as asserções de imagem (dimensão, alpha, recorte) estão escritas e
compiladas, mas nunca rodaram contra um retrato de verdade. Elas serão exercitadas na primeira
execução com fixture — e é razoável que essa primeira execução precise de um ajuste.

## 9. O que isto ainda não é

Honestidade sobre o alcance, para ninguém confiar mais do que deve:

- **Não roda no CI.** O Actions está morto por billing (#212). Hoje é um comando que um agente ou o
  Paulo roda à mão, antes de declarar um build instalável.
- **Não valida likeness.** Ele prova que *uma* imagem recortada e válida saiu do pipeline. Se o
  cartoon **parece** o pet é julgamento humano — e likeness é o coração do hook.
- **Não substitui o teste do app.** Cobre o servidor de ponta a ponta; câmera, permissões e a tela
  de reveal continuam sendo do device.
- **Não roda contra produção** enquanto a lane (b) não existir.

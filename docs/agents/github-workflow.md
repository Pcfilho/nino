# GitHub workflow — Issues + Milestones + Project + PRs

Como os quatro artefatos do GitHub se relacionam neste repo, e o protocolo que **todo chat/workspace
(humano ou agente) deve seguir** antes de tocar em trabalho. Objetivo: múltiplos workspaces Conductor
em paralelo sem colisão e sem bagunça.

## Papel de cada artefato (não duplicar informação entre eles)

| Artefato | Papel | Regra de ouro |
| --- | --- | --- |
| **Issue** | Unidade de trabalho. Fonte de verdade do *o quê* e *por quê* (spec, contexto, discussão). | Todo trabalho não-trivial começa numa issue. Nada de spec em PR ou no board. |
| **Milestone** | Meta / horizonte (`M0 · De-risk`, `M1 · Hook`, `M2 · MVP`, `M3 · Ponte (V2)`, `Ops / Marca`). | Cada issue pertence a no máx. 1 milestone. Milestone nunca carrega status de execução. |
| **Project** ([Nino Project #2](https://github.com/users/Pcfilho/projects/2)) | Camada de execução: *quando* e *quem*. Fields: Status, Priority, Size, Sprint, Workspace. | O board só aponta para issues — nunca conteúdo próprio (evitar draft items soltos). |
| **PR** | Entrega. Liga código a issue. | 1 issue = 1 branch = 1 PR. Corpo sempre com `Closes #N`. PR sem issue só para chore trivial (typo, bump). |

Triagem de labels: ver `docs/agents/triage-labels.md`. Operações básicas de issue: ver
`docs/agents/issue-tracker.md`.

## Fonte de verdade: board-only

Priority, Size, Status e Sprint vivem **só nos fields do board** — os labels `p0-p3`, `est:*` e
`status:*` foram **deletados** do repo (2026-07-02). Labels de issue são só **classificação**:
`area:*`, `type:*`, `icebox`, `v3`, `manual-paulo`, `sprint-log` + os 5 de triagem. Grooming edita
o field, nunca recria label de prioridade/estimativa/status.

**Icebox fica fora do board**: issue com label `icebox` vive só no repo (aberta, importante, sem
compromisso). Não adicionar ao board. Descongelar = passar pelo DoR e `gh project item-add` num
planning. Todo planning inclui uma olhada em `gh issue list --label icebox` (icebox review) —
congelado ≠ esquecido; a maioria vai precisar de research (`type:research`) antes de virar `Ready`.

## Fluxo de vida de uma issue

```
Backlog → Ready → In progress → In review → Done
   (triagem)  (claim)      (PR aberto)   (PR merged)
```

- **Backlog**: existe, mas não passou no Definition of Ready.
- **Ready**: passou no DoR — elegível para claim por qualquer workspace.
- **In progress**: **claimed**. Um único workspace é dono. Ninguém mais toca.
- **In review**: PR aberto aguardando review/merge.
- **Done**: PR merged, issue fechada (o `Closes #N` fecha sozinho).

### Definition of Ready (o que o grooming produz)

Issue só move `Backlog → Ready` com **tudo** isto:

1. **Contexto**: por quê + link pra fonte (brief/spike/ADR) no corpo da issue.
2. **Critérios de aceite**: 2–5 itens objetivos "está pronto quando…".
3. **Escopo negativo**: 1 linha do que NÃO entra.
4. **Fields setados** no board: Priority + Size.
5. **Label de rota**: `ready-for-agent` (AFK-safe) ou `ready-for-human` (exige decisão de
   produto/design do Paulo).

Sem isso, fica `Backlog`. Grooming = transformar Backlog nisso.

## Protocolo de claim (obrigatório antes de trabalhar numa issue)

O board é o mutex. Workspace Conductor = unidade de paralelismo; cada workspace trabalha em
**exatamente uma issue por vez**.

1. **Escolher**: itens com Status=`Ready`, sem assignee, maior prioridade primeiro (P0 > P1 > P2).
2. **Verificar**: a issue não tem assignee e Status ≠ `In progress`. Se já claimed → escolher outra.
3. **Claim** (as três coisas, nesta ordem):
   - `gh issue edit <n> --add-assignee @me`
   - Status do item no board → `In progress` + field `Workspace` = nome do workspace Conductor
   - Comentar na issue: `🔒 Claimed — workspace <nome>, branch <branch>`
4. **Trabalhar** em branch dedicada (uma por issue).
5. **Entregar**: abrir PR com `Closes #N` no corpo; mover item → `In review`.
6. **Merge**: issue fecha sozinha; mover item → `Done` (ou deixar o built-in workflow do Project
   fazer isso, se configurado na web UI).
7. **Abandonar** (workspace parou sem terminar): remover assignee, Status → `Ready`, comentar o
   estado em que ficou (branch, o que falta). Nunca deixar claim fantasma.

**Regra dura**: nunca trabalhar em issue com assignee/`In progress` de outro workspace. Se a mudança
que você precisa esbarra numa issue claimed, comente nela e coordene — não crie issue duplicada.

### Claims fantasma (stale)

Todos os agentes autenticam como `Pcfilho` — **assignee não discrimina workspace**; o discriminador
é o field `Workspace` + comentário de claim. Workspaces morrem; claims ficam. Regra:

- Claim é **stale** se: `In progress` E sem commit novo no branch declarado E sem comentário novo
  na issue há **>48h** (checar: `gh issue view <n> --comments` + `git ls-remote origin <branch>`).
- Stale **não se rouba direto**: comentar `⚠️ claim stale? workspace X sem atividade desde <data>`
  e perguntar ao Paulo.
- Exceção: issue `ready-for-agent` cujo branch declarado não existe/está vazio (claim que nunca
  começou) → des-claim autônomo: Status → `Ready`, limpar Workspace, comentar.

## Comandos (IDs do board embutidos)

Pré-requisito de auth: ver seção *Gotchas* abaixo.

```bash
PROJECT_ID="PVT_kwHOBOGQG84BcUd7"           # Nino Project (#2, owner Pcfilho)
STATUS_FIELD="PVTSSF_lAHOBOGQG84BcUd7zhW-LMQ"
# Status options: Backlog=f75ad846 · Ready=61e4505c · In progress=47fc9ee4 · In review=df73e18b · Done=98236657
PRIORITY_FIELD="PVTSSF_lAHOBOGQG84BcUd7zhW-LRc"   # P0=79628723 · P1=0a877460 · P2=da944a9c · P3=d782e55c
SIZE_FIELD="PVTSSF_lAHOBOGQG84BcUd7zhW-LRg"       # XS=6c6483d2 · S=f784b110 · M=7515a9f1 · L=817d0097 · XL=db339eb2
WORKSPACE_FIELD="PVTF_lAHOBOGQG84BcUd7zhW-PDE"    # texto: nome do workspace Conductor
SPRINT_FIELD="PVTSSF_lAHOBOGQG84BcUd7zhW-PDI"     # S1..S6 (option ids: gh project field-list)

# Listar itens do board (JSON: status, assignees, número da issue)
gh project item-list 2 --owner Pcfilho --format json --limit 200

# Achar o item-id do board a partir do número da issue
gh project item-list 2 --owner Pcfilho --format json --limit 200 \
  | jq -r '.items[] | select(.content.number == <N>) | .id'

# Mover Status (claim / review / done)
gh project item-edit --project-id "$PROJECT_ID" --id <ITEM_ID> \
  --field-id "$STATUS_FIELD" --single-select-option-id 47fc9ee4   # In progress

# Adicionar issue nova ao board
gh project item-add 2 --owner Pcfilho --url https://github.com/Pcfilho/nino/issues/<N>
```

Editar field `Workspace`: `gh project item-edit --project-id "$PROJECT_ID" --id <ITEM_ID> --field-id "$WORKSPACE_FIELD" --text "<nome-do-workspace>"`.

## Sprints e cerimônias (Paulo + Claude)

**Sprint = batch de foco, não janela de tempo.** Solo + agentes paralelos: o gargalo é a
capacidade de review/merge do Paulo, não headcount — time-box rígido vira teatro.

- **Planning**: escolher 5–10 issues `Ready` (P0 primeiro), marcar field `Sprint` (S1, S2…).
  Cada item → um workspace Conductor. `Target date` guarda intenção, não é lei. Options S1–S6
  esgotaram? Adicionar S7+ via `updateProjectV2Field`. Planning inclui **icebox review** (acima).
- **Fechamento por estado, não por data**: sprint acaba quando itens estão `Done` ou devolvidos
  explicitamente a `Ready`. Aí: retro curta → fecha sprint-log → abre o próximo.
- **Item não entra no meio do sprint.** Descoberta nova → `Backlog`/`Ready`, espera o próximo
  planning. Exceção única: bug que bloqueia item do próprio sprint.
- **Registro = issue `sprint-log`** (título `Sprint S1`, label `sprint-log`, **fora do board**,
  sem milestone): corpo = objetivo em 1 frase + itens `#N` + capacidade; comentários = eventos
  mid-sprint; último comentário = retro; fechar ao encerrar. Retro do S2 começa lendo a do S1.
  (Por que não milestone: issue só tem 1 milestone e ele já carrega a meta de produto M0–M3;
  milestone não tem comentários/timeline.)
- **Skills**: `pm-execution:sprint` / `sprint-plan` / `retro`; grooming com `write-stories`,
  `prioritization-frameworks`, `wayfinder` (trabalho maior que uma sessão). Dados de retro vêm de
  `item-list` filtrado — não reconstruir na mão.

| Eixo | Artefato |
| --- | --- |
| Meta de produto (permanente) | Milestone M0–M3 / Ops |
| Pertinência ao sprint (efêmero) | Field `Sprint` no board |
| Narrativa da cerimônia (histórico) | Issue `sprint-log` |

## Gotchas de auth neste ambiente

- Workspaces Conductor exportam `GH_TOKEN` com scopes antigos, que sobreporia o keyring do `gh`.
  **Neutralizado**: `.claude/settings.json` do repo seta `GH_TOKEN=""` → `gh` cai pro keyring
  (que tem scope `project`). Se um comando `gh project` falhar com `INSUFFICIENT_SCOPES`, rodar
  com `unset GH_TOKEN &&` como fallback e conferir `gh auth status`.
- Ler o board exige scope `read:project`; **escrever** (item-edit, field-create, project edit)
  exige scope `project`. Corrigir com `gh auth refresh -s project --hostname github.com`
  (interativo, humano roda).
- Keyring é da máquina: agente em cloud/CI (sem keyring) precisa de token próprio com scope
  `project` no ambiente.
- `gh project edit` tem bug de GraphQL em algumas versões — usar `gh api graphql` com
  `updateProjectV2` como fallback.
- Views do Project (kanban/tabela, agrupamento, ordenação) **não são configuráveis via API** —
  só na web UI. Tudo abaixo da view (fields, itens, status) é scriptável.
- Workflows built-in do Project também são **read-only via API**. O "Auto-add to project" deve
  filtrar `is:issue` (PR não vira item — entra pelo link `Closes #N`). Se aparecer PR como card,
  alguém mexeu no filtro: remover o card (`gh project item-delete`) e avisar o Paulo.

## Gotchas de PR (aprendidos na marra, 2026-07-22)

> **Cada gotcha traz o comando que a verifica.** O leitor deste bloco é alguém que **suspeita
> ter caído** numa delas — precisa de comando, não de história. *Gotcha que não diz como se
> verifica é anedota.*

- **Suíte verde não prova o que você acha, se o mock apagou a dependência.** Reverter o código e
  ver o teste ficar vermelho é necessário e **não é suficiente**: na #371, seis cercas passaram
  nesse critério e mesmo assim não cobriam nenhum dos três defeitos reais, porque o mock devolvia
  um objeto já resolvido e imutável — freshness, janela de carregamento e o parâmetro `enabled`
  ficaram invisíveis. **Regra:** quando o defeito plausível está no *comportamento temporal* de
  uma dependência, o mock precisa deixar você mudar o estado DEPOIS da montagem. Caso concreto,
  a regra derivada e o comando que procura o sintoma: `docs/agents/cercas-de-teste.md`.

- **Conflito em arquivo compartilhado apresenta lados ADITIVOS como se fossem alternativas — e a
  escolha errada é invisível.** Aconteceu em 2026-07-25 entre a #248 e a #232, as duas somando um
  `describe` novo ao mesmo `apps/mobile/src/screens/WeightCurve/index.test.tsx`. Ficar com um lado
  teria **apagado da `main` os testes já mergeados do outro**, com `tsc`, `jest` e `lint` **todos
  verdes** — teste deletado não falha, apenas some. Vale para `i18n/resources.ts`,
  `constants/tokens.js`, arquivos de rota e qualquer teste com vários `describe`.
  **Regra:** pergunte se os lados são alternativos ou aditivos (neste repo quase sempre são
  aditivos: fique com os dois) e confira o **inventário**, não o build:

  ```bash
  # depois de resolver: o número tem que bater com o esperado (os dois lados somados)
  grep -c "^describe" <arquivo-de-teste>
  # i18n: chave sumida não é pega pelo lint (ele só garante que toda t() RESOLVE)
  git show origin/main:apps/mobile/src/i18n/resources.ts > /tmp/main-i18n.ts  # e diffar as chaves
  ```

  O caso inteiro, com os blocos de conflito reais, está na issue de método **#448**.

- **Push num branch cujo PR já foi mergeado não vai a lugar nenhum — e é aceito em silêncio.**
  O `git push` responde OK, o commit fica no branch, e **ninguém é avisado**: nem quem empurrou,
  nem quem mergeou. Aconteceu no #364: o merge foi às 05:53:28, o commit seguinte às 05:54:52 —
  84 segundos depois — e o conteúdo só reapareceu num PR posterior, por cherry-pick.
  **Regra:** depois de pedir review, não se empurra mais nada; se surgiu conteúdo novo,
  abre-se **PR novo**. E antes de assumir que um fix já está na `main`, **conferir — não
  lembrar**:

  ```bash
  gh pr view <N> --json mergedAt,headRefOid,commits   # o que de facto foi mergeado
  git show -s --format=%ci <sha-suspeito>             # committer date do commit em dúvida
  git branch -a --contains <sha-suspeito>             # em que refs ele vive
  ```

  **Committer date depois do `mergedAt`** + o commit **só no branch do PR** = caiu nesta.
  *(Diagnóstico errado que isto substitui: "squash merge perde o que veio depois da revisão".
  Não perde. Squash esmaga o que existe **no momento do merge** — o problema é o branch morto.)*
- **O registro durável é a mensagem do `git commit`, não o corpo do PR.** Régua declarada, porque
  isto é **configuração deste repo** e não lei do git: hoje `Pcfilho/nino` está em
  `squash_merge_commit_title: COMMIT_OR_PR_TITLE` + `squash_merge_commit_message:
  COMMIT_MESSAGES` (confira com `gh api repos/Pcfilho/nino --jq '.squash_merge_commit_message'`).
  Na prática:
  - **o corpo do PR não entra em lado nenhum** — é editável para sempre e some do histórico;
  - **a mensagem de cada commit entra INTEIRA** — subject *e* corpo, de todos os commits do PR;
  - **o subject do merge** é o título do PR quando há mais de um commit, ou o subject do commit
    único quando só há um.

  **Consequência que inverte o desânimo da regra antiga:** *escreva o porquê no `git commit`,
  não só no PR.* Foi isso que salvou o #381 — a correção do diagnóstico falso foi para a
  mensagem do segundo commit, então **ela está na `main` três parágrafos abaixo do erro**, com
  os timestamps, na ordem. O histórico ficou **auto-corrigido**, e não por sorte.
  **Se a configuração mudar** (a alternativa faz o corpo do PR virar a mensagem), esta gotcha
  muda junto — por isso a régua está escrita.

  ```bash
  git log -1 --format=%B <sha-do-merge>   # o que REALMENTE aterrissou, subject + corpo
  ```
- **Erro de enquadramento corrige-se no subject QUE VAI ATERRISSAR — e ele nem sempre é o
  título do PR.** Pela régua acima: **mais de um commit → o subject é o título do PR** (editável
  no `gh pr edit`); **commit único → o subject é o do próprio commit**, e aí **editar o título
  do PR não corrige nada** — exige `git commit --amend` + force-push **antes** do merge.
  **Contra-exemplo no repo:** no **#382** o título do PR era *"fix(mobile): liberar histórico
  médico no V1"*, o único commit dizia *"fix(mobile): make medical history free"*, e o que ficou
  na `main` foi **o do commit**. O título do PR não foi a lado nenhum — e PR de commit único é o
  formato da maioria dos PRs pequenos deste repo.
  **Logo, corrige-se em dois lugares:** o subject que vai aterrissar (título do PR **ou** amend
  do commit, conforme o caso) **e** a mensagem do commit da correção, que fica inteira ao lado
  do erro. *Custou este caso: a `main` carrega "as 2 linhas que o squash perdeu" no subject do
  #381 — que tinha dois commits, então lá o título do PR era mesmo o alvo.*
- **Corpo de PR/comentário com backtick, `$` ou bloco de código vai de `--body-file`** (ou
  heredoc com delimitador **citado**: `<<'EOF'`). Em `--body "…"` o shell interpreta antes do
  `gh` ver o texto, e o trecho **some sem erro visível**. A releitura é o teste:

  ```bash
  gh pr view <N> --json body --jq .body | grep -o '`[^`]*`'   # o que foi realmente publicado
  gh pr view <N> --json comments --jq '.comments[-1].body'    # idem para o último comentário
  ```
- **Em doc, cite por trecho entre aspas, nunca por número de linha.** *Endereço envelhece;
  trecho se confere com `grep -F`.* E a obrigação que o padrão cria: **o trecho citado tem de
  ser grep-ável de verdade** — trecho parafraseado é pior que número de linha, porque parece
  verificável e não é.

## Cerca: PR de asset não mergeia sem as issues de uso

**O padrão medido, e ele não é negligência de ninguém.** Os 10 emojis do Nino entraram no bundle
na **#265** e **nenhuma tela os usou até a #280** — meses depois. A #265 entregou **exatamente o
que prometeu** (*"Nenhuma superfície de UI alterada (assets-only; zero mudança de tela)"*) e
delegou o uso: *"Primeiras integrações de USO (404/erro, EmptyState compact etc.) acontecem nas
issues das telas donas, não nesta"*. O parêntese é o agravante: a #265 **sabia nomear as telas** —
e mesmo assim **essas issues nunca foram criadas.** A `spec-10-nino-emoji.md` tinha o mapa de uso
(§3, nove momentos) e, nos critérios de aceite (§6), a ordem: *"Primeiras integrações na ordem do
mapa §3: rating do reveal → 404/erro →"* … *"(cada uma dentro da issue da tela dona, não como
varredura)"*. Quase nada virou trabalho. Resultado: **asset pago, gerado, revisado, versionado — e
morto no repo.**

> **A delegação sem link é delegação para ninguém.** O PR estava certo, a spec estava certa, e o
> valor não aconteceu — porque uma promessa do tipo *fica para a issue da tela dona* (frase-tipo,
> não citação) não cria issue nenhuma.

**A cerca.** Um PR que entrega **asset** — ou qualquer artefato cujo valor **só existe quando
outro PR o consome** (token, componente sem call-site, endpoint sem cliente, string de i18n,
flag) — **só mergeia se apontar para as issues de uso**. Três formas aceitas:

1. **issues de uso já existentes**, linkadas por número no corpo do PR;
2. **issues criadas no mesmo momento** do PR (o `gh issue create` faz parte da entrega);
3. **uma issue-mapa** que enumere os consumidores previstos, quando ainda não se sabe partir.

Em qualquer das três, o link tem de valer nos **dois sentidos** — é o que o critério abaixo mede.

**O que o reviewer procura — o critério é o BACKLINK, não a citação.** *Citar uma issue não é a
issue ter assumido o consumo.* Critério: **cada consumidor apontado pelo PR cita de volta, no corpo
dela, o `#N` do asset.** Backlink zero = o consumidor nunca ficou sabendo = bloqueante.

```bash
gh pr view <N> --json body --jq .body | grep -oE '#[0-9]+' | sort -u  # candidatos a consumidor
gh issue view <M> --json title,state                                  # é de USO? está aberta?
gh issue view <M> --json body --jq .body | grep -c '#<N-do-asset>'    # 0 = não assumiu → bloqueia
```

**Por que o backlink e não a contagem de `#N`** — medido contra o caso que motivou a cerca
(`grep -o '#<origem>' | wc -l` no corpo de cada consumidor):

| consumidor apontado | origem | backlinks | veredito |
| --- | --- | ---: | --- |
| #231, citada pela #265 | #265 | 0 | reprova |
| #262, citada pela #265 | #265 | 0 | reprova |
| #260, citada pela #265 | #265 | 0 | reprova — e nem é issue, é o PR da spec |
| **#394** | #378 | 3 | aprova |
| **#395** | #265 | 2 | aprova |

A #265 cita três `#N` no corpo: **um critério de contagem a aprovaria**, e o asset ficaria morto do
mesmo jeito. Nenhum dos três apontados sabia que era consumidor — é essa a diferença que o backlink
mede, e é por isso que ele fica no lugar do *"tem `#N`?"*.

**O exemplo do que fazer — e de quando.** A **#394** (mapa de integração dos stickers de cuidado,
aprovados no #378) e a **#395** (adotar os emojis no EmptyState compact, o último momento da ordem
da spec-10 §6) são exatamente esta cerca aplicada. **A diferença é o tempo:** elas são o remendo
feito *depois* de o padrão ter custado meses. A cerca existe para que o próximo set de assets
nasça com as suas issues de uso **no mesmo momento**, não meses depois.

*Regra-mãe — **heurística, não bloqueante**, e sem comando de propósito:* **quem entrega metade de
um valor entrega também o link para a outra metade.** Fica como frase de cabeceira porque cerca que
vale para qualquer PR é cerca que o time contorna; **o que se cobra é a de cima**, delimitada ao
artefato que só vale quando outro PR o consome.

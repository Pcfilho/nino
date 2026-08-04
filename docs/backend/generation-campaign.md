# Campanha de geração — a alavanca operacional dos tetos (#399)

Como **elevar o teto de geração e zerar o contador do dia sem deploy**, e o freio de custo que
vem grudado nisso. Fonte: pedido do Paulo em 2026-07-22, depois de bater em "Limite de gerações
atingido" na primeira geração de teste do build 14:

> *"reseta o limite diário, essa operação inclusive tem que ser fácil de realizar do nosso lado,
> caso eu queira realizar estratégias de marketing no futuro."*

## O problema que ela resolve

Os tetos de geração são env var do Cloud Run (`GENERATION_DAILY_GLOBAL_LIMIT` e companhia). Mudar
env var cria revisão nova — é deploy com outro nome, exige alguém acordado com acesso ao console, e
o contador só zera sozinha na meia-noite UTC. Nas duas situações que importam (o Paulo querendo
testar AGORA, e uma campanha de marketing de fim de semana) isso é lento demais para servir.

A campanha move a decisão para o **banco**: uma linha em `generation_campaigns` vale mais que a env
enquanto a janela estiver aberta, e para de valer sozinha quando ela fecha.

## Comandos

Rodam com acesso ao banco (local, ou Cloud SQL via proxy) — **não há rota HTTP**, pelo mesmo
critério do `spend:report`: isto move dinheiro real, e a proteção dele é o acesso ao banco, não um
token novo pendurado numa rota nova que ninguém vigia.

```bash
pnpm api campaign status

# fim de semana de lançamento: teto de 200/dia por 48h, cortando em US$ 20 de gasto
pnpm api campaign open --label "fim de semana de lançamento" --limit 200 --cap-usd 20 --hours 48

# o caso do Paulo: preciso testar agora, o contador do dia já estourou
pnpm api campaign open --label "teste do build 15" --limit 25 --cap-usd 3 --hours 2 --reset

pnpm api campaign close --reason "campanha encerrada"
```

| flag | obrigatória | o que faz |
| --- | --- | --- |
| `--label` | sim | como você reconhece a campanha depois |
| `--limit` | sim | teto GLOBAL de unidades/dia durante a janela |
| `--cap-usd` | sim | teto DURO de gasto da janela, em USD |
| `--hours` | não (24) | duração da janela (máximo 168 = 7 dias) |
| `--reset` | não | zera o contador do dia AGORA |
| `--regeracao` | não (env) | teto de regeração durante a janela (também só sobe) |

**Não existe `--reserva`.** O teto de regeração que vale é `min(regeração, global − reserva)`, então
subir a reserva de aquisição APERTARIA a regeração — a alavanca virando freio pela porta dos fundos.
Reserva continua sendo decisão de env, que passa por revisão.

## As cinco regras que valem a pena saber de cor

1. **`--cap-usd` é obrigatório.** Abrir a mão de geração é gastar mais no Gemini, e o pool é
   compartilhado com o Dr. Pet debaixo de um budget de R$720/mês ≈ US$132 (#359). Alavanca de generosidade sem
   freio de custo é como a issue diz que ela nasce errada — então sem número de teto não há
   campanha.
2. **O teto de gasto conta a conta INTEIRA da janela — imagem + chat.** Os dois gastam da mesma
   conta Google desde a decisão Gemini-first (#359), e o budget que a campanha precisa respeitar
   também não distingue os dois. Um cap que só olhasse geração deixaria o chat furar a fatura por
   baixo.
3. **Cap atingido não fecha a campanha: deixa ela inerte.** Os tetos base voltam a valer sozinhos,
   sem ninguém precisar acordar, e a linha continua na tabela para o operador ver o que aconteceu.
   O `status` mostra `⚠ TETO DE GASTO ATINGIDO`, e o servidor loga em nível `error` (candidato a
   alert policy no Cloud Logging).
4. **A campanha só SOBE teto.** Valor abaixo do teto base é ignorado (`Math.max`), e a reserva de
   aquisição está fora do alcance dela justamente porque subir a reserva apertaria a regeração.
   Apertar continua sendo decisão de env/deploy, que passa por revisão — uma alavanca que também
   aperta é um jeito de derrubar o funil às 3h da manhã com um comando digitado errado.
5. **O `--reset` não apaga job nenhum.** Ele adianta o início da janela de contagem (`counts_from`)
   — apagar linha de `generation_jobs` destruiria o histórico de custo, que é o que sustenta o
   `spend:report` e a auditoria de fatura. E vale **só para o dia em que foi emitido**: amanhã
   00:00 UTC já é mais tarde que ele, e a contagem volta ao normal sozinha.

## O cap é da JANELA, não do mês

Dito com todas as letras porque é a limitação mais fácil de confundir com proteção: o teto duro
vale para a campanha aberta. Fechar uma campanha que bateu o cap e abrir outra **zera o
acumulador** — e nada no código impede isso, porque impedir seria travar a alavanca justamente
quando o operador decidiu, com o número na frente, que vale a pena gastar mais.

O freio contra a sequência de campanhas é o número, não o código: `status` e `open` imprimem o
**gasto do mês até agora** ao lado do budget declarado (US$132/mês ≈ R$720). Quem abrir a segunda
campanha do mês vê quanto já foi. O alerta de 50/90/100% do Cloud Billing continua sendo o aviso
independente.

**Atenção ao ler esse número:** os US$132 são o custo do teto BASE (25 gerações/dia × US$0,176 × 30,
ver `provider-spend-monitoring.md`). Campanha é volume ACIMA do teto base, então o `--cap-usd` não
sai do budget: ele **soma** a ele.

## Propagação: até 30 segundos

Cada instância viva do Cloud Run relê a campanha a cada `GENERATION_CAMPAIGN_TTL_MS` (default
30s). Consequências, ditas em voz alta em vez de descobertas no susto:

- abrir ou fechar campanha **não é instantâneo** — vale em no máximo um TTL;
- o gasto pode passar do teto duro por até um TTL de gerações (~US$ 0,7 no ritmo atual) antes da
  campanha virar inerte.

O preço alternativo seria somar gasto dentro da transação de admissão — no caminho quente de todo
request de geração. O TTL é a troca deliberada.

## Cercas na própria tabela

A tabela é editável à mão por quem tem o banco, então as regras que doem estão em `CHECK`, não só
no script: `ends_at > starts_at`, `hard_cap_usd > 0`, `daily_global_limit > 0` e
`counts_from <= starts_at`. A última é a mais importante: `counts_from` no futuro faria toda soma
do dia (`created_at >= counts_from`) devolver zero — o teto diário desligado sem ninguém pedir. A
mesma cerca existe na leitura (`applyCampaign` ignora reset no futuro), para o caso de relógio
torto.

## Uma campanha por vez

`open` recusa se já houver outra valendo (`CampaignAlreadyOpenError`), serializado por
`pg_advisory_xact_lock(118)`. Duas campanhas simultâneas fariam o teto efetivo depender de qual
linha o servidor lesse primeiro, e teto de dinheiro não pode depender de ordenação.

## Em `GENERATION_MODE=stub` ela não faz nada

Lá o teto global já é infinito (#126, porque não há provider nem centavo em risco). O `status`
avisa. Campanha é ferramenta de produção.

## Como os scripts de ops rodam (e onde eles AINDA não rodam)

Descoberto ao implementar esta issue, medindo em vez de supondo:

- **`tsx` não serve para script que sobe o contexto Nest.** Ele usa esbuild, que não emite
  `design:paramtypes`; sem esses metadados a injeção por tipo do Nest quebra com
  `Nest can't resolve dependencies of the GenerationService (?, ...)`. Isso vinha desde sempre:
  `spend:report` e `storage:sweep` **nunca conseguiram subir** na `main`. Os quatro scripts de ops
  passaram a rodar com `ts-node` (`transpileOnly`) localmente e com `node` puro sobre o `dist/` em
  produção — inclusive o `generation:smoke`, que não usa DI e funcionava no `tsx`: um runner só
  para todos vale mais que economizar meio segundo de boot em um deles.
- **`test/` não era typechecado** (`include` do `tsconfig.json` é só `src/**`). Agora
  `pnpm api typecheck` roda também `tsconfig.test.json`.
- **Os scripts moram em `src/ops/` (#459)**, e não numa pasta `scripts/` fora do build: assim o
  `nest build` os compila para `dist/ops/*.js` e eles existem dentro da imagem de produção, que
  empacota só `dist/` sem devDeps. Comando local: `pnpm api campaign …`; comando dentro do
  container (Cloud Run Job da #422): `node dist/ops/storage-sweep.js`.

## Onde isso mora no código

| peça | arquivo |
| --- | --- |
| tabela | `apps/api/src/db/schema/generation-campaigns.ts` |
| leitura/escrita | `apps/api/src/modules/generation/generation-campaign.repository.ts` |
| tetos efetivos + cache + cap de gasto | `apps/api/src/modules/generation/generation-campaign.service.ts` |
| CLI | `apps/api/src/ops/campaign.ts` |
| gasto da janela | `apps/api/src/modules/spend/spend.repository.ts` (#359) |

## O que esta issue NÃO cobre

- **Reconciliação com a fatura.** O gasto vem do que o pipeline registrou (`generation_stage_metrics`
  + `chat_messages`), não do Cloud Billing. O cutout da Recraft é estimativa — ver o aviso do
  `spend:report` e `provider-spend-monitoring.md`.
- **Teto separado por finalidade** (imagem vs chat). Continua sendo o escopo da #359; aqui o cap é
  único porque o budget também é.

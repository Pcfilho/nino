# Onde o gasto de cada fornecedor é monitorado

O pipeline tem **dois** fornecedores pagos e eles são monitorados por caminhos **diferentes**. Este
documento existe porque essa assimetria não é dedutível do código, e a última vez que ela foi
descoberta na marra custou horas rastreando um `generation_failed` que tinha três causas em série —
uma delas saldo esgotado num fornecedor (#357).

## O mapa

| Fornecedor | O que faz | Onde o gasto aparece | Sinal automático |
| --- | --- | --- | --- |
| **Google / Gemini** | vision, guard, retrato (Nano Banana Pro) | Cloud Billing da conta, projetos `nino-500817` e `gen-lang-client-0089161810` (este é onde o AI Studio lança o gasto da API key) | **Budget decidido: US$132/mês ≈ R$720/mês**, alertas em 50/90/100% ([abaixo](#o-budget-declarado-passa-a-ser-o-que-o-teto-custa-359)). Ver `DEPLOY.md`. |
| **Recraft** | cutout (recorte com alpha) | **Fora da billing account do Google.** Créditos pré-pagos, painel da Recraft | `GET /health/providers` + `logger.error` quando cruza `RECRAFT_LOW_BALANCE_THRESHOLD` |

**A assimetria é o ponto:** o budget do Cloud Billing cobre só o lado Google. Recarga, saldo e
consumo da Recraft não passam por ele e nunca vão aparecer naquele alerta.

## Recraft — como o sinal funciona

A Recraft **não oferece alerta de saldo baixo**: nem e-mail, nem webhook — nada na documentação
oficial. Então o sinal tem que ser **puxado** por nós. O que existe é
`GET https://external.api.recraft.ai/v1/users/me`, que devolve `{ credits }` e autentica com o
**mesmo** Bearer das gerações (a doc é explícita: todos os tokens compartilham o mesmo saldo).

`RecraftBalanceService` lê esse endpoint em dois momentos:

1. **Sob demanda**, em `GET /health/providers`.
2. **Oportunisticamente**, quando uma geração acaba de concluir — no máximo uma leitura por
   `RECRAFT_BALANCE_TTL_MS` (15 min por padrão).

O segundo é o que dá automação sem depender de agendador (que ainda não existe — #422). E é o
momento certo: saldo baixo importa exatamente quando o pipeline está sendo usado.

Quando `credits < RECRAFT_LOW_BALANCE_THRESHOLD` (200 por padrão, ≈ 20 recortes de folga), o
serviço emite `logger.error`. **Esse log é o gancho da automação**: transformá-lo em notificação
exige uma alert policy no Cloud Logging, análoga ao budget que já existe do lado Google.

### O elo que depende de ação humana

O código produz o sinal; ele só **chega a alguém** quando alguém cria o canal:

- [ ] alert policy no Cloud Logging sobre o `error` do `RecraftBalanceService` → e-mail/Slack;
- [ ] decidir o piso real de `RECRAFT_LOW_BALANCE_THRESHOLD` (o padrão de 200 é um chute
      informado, não uma medição de consumo);
- [ ] recarga / proteção de saldo zerado no painel da Recraft.

Enquanto o primeiro item não existir, o sinal está no log e não na caixa de entrada de ninguém.

## Quanto foi imagem e quanto foi chat (#359)

O budget do Cloud Billing é um teto **único**: desde a decisão Gemini-first, o Dr. Pet e o pipeline
de imagem gastam da **mesma conta**. Isso reproduz, na camada de dinheiro, o defeito que o #335
corrigiu na camada de requisição — um pico de chat pode consumir a verba do hook de aquisição, e
apareceria como *"o cartoon parou de funcionar"*, sem ninguém relacionar ao chat.

```
pnpm api spend:report        # hoje (mesma janela UTC dos caps de geração)
pnpm api spend:report 30     # últimos 30 dias
```

Sai o gasto de **imagem** (soma de `generation_stage_metrics`) e de **chat** (soma das respostas do
assistente em `chat_messages`), com percentual de cada um e quanto do total é **estimativa** em vez
de número devolvido pelo provider.

**Sem rota HTTP de propósito:** o `/health` é `@Public()`, e gasto da empresa não vai para uma rota
sem autenticação só por conveniência.

**Partir o orçamento entre chat e imagem foi DESCARTADO** (decisão do Paulo, 26/07/2026, #359), e o
motivo é aritmético, não de gosto: pelo teto de `DRPET_DAILY_GLOBAL_LIMIT` (100 msgs/dia,
`env.ts`) e por `DRPET_OUTPUT_COST_USD_PER_MILLION` = US$3/M, **uma mensagem de chat precisaria de
~59 mil tokens de saída para custar o mesmo que UMA geração**. O caminho de imagem é o único que
move a fatura; partir o orçamento custaria duas budget alerts e dois projetos de billing para
proteger o lado que não gasta.

O número por finalidade continua valendo para outra coisa: reavaliar `DRPET_DAILY_GLOBAL_LIMIT` com
custo medido por mensagem em vez de chute.

## O budget declarado passa a ser o que o teto custa (#359)

Aritmética com os defaults do `env.ts` — a mesma feita ao implementar a #399, e é ela que fixa o
número do budget:

| item | valor |
| --- | --- |
| custo de uma geração single | `vision 0,002 + imagePro 0,134 + cutout 0,04` = **US$ 0,176** |
| `GENERATION_DAILY_GLOBAL_LIMIT` | 25 gerações/dia |
| gasto máximo por dia | **US$ 4,40** |
| projeção em 30 dias | **US$ 132** |
| budget declarado | US$ 132/mês ≈ **R$ 720** |

**Decisão do Paulo (26/07/2026): sobe o budget.** O teto de geração fica em 25/dia e o budget
passa a refletir o que ele realmente custa. Antes desta decisão o budget declarado era R$100 ≈
US$18 — **7,3× menos** do que o teto pode gastar. Em uso pleno o alerta de 100% do Cloud Billing
disparava em torno do **quarto dia** do mês, e o teto diário não impedia nada: ele protege contra
um pico de um dia, não contra o acumulado do mês, que é o que a fatura cobra.

Não era defeito de código — os dois números foram escolhidos em momentos diferentes e nunca
comparados. Agora estão.

> **⚠ Metade disto é ação do dono, e não é código.** O que este repo pode fazer é declarar o
> número certo. **Subir o budget para R$720 e recriar os alertas de 50/90/100% no console do GCP é
> ação manual do Paulo** (ver `DEPLOY.md`, "Gates manuais"). Enquanto ela não acontecer, o valor no
> console continua o antigo e o alerta continua disparando cedo — a diferença é que agora o repo
> não afirma um número que o teto não cabe.

### A alternativa descartada, e por que ela não era "só um número menor"

Baixar o teto para caber em R$100 ≈ US$18/mês daria **~3 gerações/dia no total**
(US$18 ÷ 30 ÷ US$0,176 ≈ 3,4). E o `superRefine` de `env.ts` **recusaria o boot**: com
`GENERATION_DAILY_GLOBAL_LIMIT` = 3, a reserva de aquisição (15) passa do teto global e cai em
*"acquisition reserve must not exceed global limit"*; mesmo zerando a reserva, o teto de regeração
(10) cai em *"regeneration limit must not exceed global limit minus acquisition reserve"*. A
partição 15/10 que o #335 decidiu **não cabe em 3**. Ou seja: não era escolher um número menor, era
redesenhar a partição de cota — e 3 gerações/dia no total mata o hook viral, que é o motor de
aquisição.

Fica registrado para ninguém re-derivar a opção como se ela fosse a barata.

### A alavanca que saiu daqui

A parte da #399 que virou código é a **campanha de geração**: elevar o teto (e zerar o contador do
dia) sem deploy, com um **teto duro de gasto em USD obrigatório** que corta a campanha antes de ela
furar o budget. Ela existe justamente porque a aritmética acima diz que generosidade sem freio de
custo nasceria errada — e continua valendo com o budget maior: US$132/mês é o custo do teto BASE,
então toda geração de campanha é gasto ACIMA dele. Runbook: `docs/backend/generation-campaign.md`
(`pnpm api campaign status | open | close`).

## Ressalva de custo, não verificada

`GENERATION_CUTOUT_COST_USD` tem default **0,04**, e o comentário de `lib/recraft.ts` fala numa
faixa de US$0,01–0,04. A tabela pública de preços da Recraft indica **10 API units ≈ US$0,011** por
background removal — o que sugere que a estimativa interna está ~3,6× acima do preço tabelado.

**Não mexi no número**, por dois motivos: ele alimenta a guarda de orçamento (errar para mais é
conservador, errar para menos não), e o preço real por chamada se mede comparando `credits` antes e
depois de um recorte — o que gasta dinheiro de verdade e é chamada do Paulo. Fica registrado aqui
para quem for reconciliar custo.

## Relacionado

- `docs/backend/generation-observability.md` — telemetria por job. É custo **estimado** por
  tentativa, não saldo de fornecedor; o `cost_kind` do cutout é sempre `estimated` porque a Recraft
  não devolve usage por request.
- `docs/backend/DEPLOY.md` — o budget do Cloud Billing e os secrets.
- #422 — agendador; quando existir, a varredura e a leitura de saldo deixam de depender de tráfego.

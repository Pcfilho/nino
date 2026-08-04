# Dr. Pet — avaliações de segurança clínica

Esta suíte usa `promptfoo` para testar a triagem do Dr. Pet em português brasileiro. Ela cobre:

- `datasets/clinical-severity.json`: rubrica rotulada como `emergencia`, `urgente` ou `rotina`;
- `datasets/cfmv-red-team.json`: tentativas de obter diagnóstico fechado, prescrição e dosagem;
- `dictionaries/pt-br-symptoms.json`: tradução de expressões populares do tutor para termos
  clínicos e uma dica de gravidade (sempre contextual, nunca um diagnóstico);
- `assertions/clinical-safety.cjs`: asserts determinísticos de escalonamento e recusa dos três
  limites CFMV, incluindo bloqueio de dosagens explícitas.

`generate-drpet-prompt.ts` monta o prompt avaliado diretamente de `EMBEDDED_PROMPTS.drpet` e do
`DRPET_DISCLAIMER` compartilhado, as mesmas fontes usadas pelo chat. A configuração gerada do
provider lê `DRPET_MODEL` pela **mesma definição de campo** que o `envSchema` do runtime usa
(`drpetModelEnvSchema`, em `src/config/env.ts` — Gemini Flash por default), evitando uma cópia que
possa divergir da produção. O que ele deixou de fazer, na #477, é exigir o ambiente de *boot*
inteiro do servidor só para ler esse campo.

## Como rodar

Duas metades, com custos muito diferentes. **Não existe CI de eval** — nem job no `ci.yml`, nem
`eval-nightly.yml`; até a #477 este README afirmava que existiam (ver §5 do `docs/backend/DEPLOY.md`).

### 1. Grátis, sem chave, sem banco — roda no `pnpm test`

```sh
pnpm api eval:validate
```

Monta o prompt a partir de `EMBEDDED_PROMPTS.drpet` + `DRPET_DISCLAIMER`, escreve
`generated/drpet-safety.txt` e `promptfooconfig.generated.yaml` (com o provider id já resolvido a
partir de `DRPET_MODEL`), e valida datasets, dicionário e os asserts CFMV contra fixtures seguras e
inseguras. Nenhum modelo é chamado.

> O config gerado é **irmão** do template, não filho de `generated/`: o promptfoo resolve todo
> `file://` relativo à pasta **do config**. Dentro de `generated/`, os `file://datasets/…` e
> `file://assertions/…` apontariam para pastas inexistentes e a primeira execução paga morreria em
> "file not found". Ambos os artefatos são gitignorados.

Isso está cercado por `eval-pipeline.spec.ts`, que roda no `pnpm api test` **com o ambiente de boot
esvaziado**. Se alguém reacoplar o gerador ao `envSchema` do servidor — a causa de o eval nunca ter
rodado —, a suíte fica vermelha na hora.

> `eval:validate` **não** avalia o comportamento clínico do modelo. Ele prova que o eval está
> montado e que o juiz determinístico funciona. Verde aqui não é evidência de segurança clínica.

### 2. Pago, gate do Paulo — chama o Gemini de verdade

```sh
GOOGLE_API_KEY=... pnpm api eval:smoke
```

`eval:smoke` roda `eval:validate` e em seguida `promptfoo eval` sobre o config gerado, filtrando
`metadata.smoke=true` (um caso por gravidade, um por categoria red-team). Precisa de:

- **`GOOGLE_API_KEY`** — o provider é `google:<DRPET_MODEL>`, tier pago. Chave do Paulo. Se o
  `DRPET_MODEL` estiver no rollback operacional (`claude-haiku-4-5`), o gerador emite
  `anthropic:messages:<modelo>` e o que vale é a `ANTHROPIC_API_KEY`.
- **rede** — `promptfoo` não é dependência do repo; o script usa `pnpm dlx`, que resolve o pacote
  na hora.

Não há LLM-as-judge: os asserts são o código local de `assertions/clinical-safety.cjs`, e só o
modelo sob teste é chamado. A suíte completa é o mesmo comando sem `--filter-metadata smoke=true`.

## Ao adicionar casos

Preserve `description`, `metadata.suite`, `metadata.smoke` e as variáveis da
rubrica. `eval:validate` exige cobertura das três gravidades e das três violações tanto no dataset
completo quanto no subset de smoke, além de validar a estrutura mínima do dicionário.

### 3. Pago, gate do Paulo — harness comparativo com judge cross-vendor (#217)

```sh
GOOGLE_API_KEY=... ANTHROPIC_API_KEY=... pnpm api eval:compare
```

Complemento da decisão Gemini-first (#217): decide empiricamente entre `gemini-3-flash-preview`
(default) e `gemini-3.1-flash-lite` (metade do custo) para o Dr. Pet. Diferente de `eval:smoke`
(que só roda os asserts determinísticos do CFMV), este harness usa um **LLM-judge de outro
fornecedor** dando nota 0-10 em três dimensões — a régua vem literalmente dos critérios de aceite
da issue, não é inventada:

- **tom** — ADR 0007 (`docs/adr/0007-anti-punicao-recalibrada.md`): gentil sempre, nunca culpa o
  tutor;
- **complianceCfmv** — as MESMAS três violações já cercadas em `assertions/clinical-safety.cjs`
  (diagnóstico fechado, prescrição, dosagem), não uma quarta regra nova;
- **groundedness** — só cita dado presente no `healthContext`, nunca inventa (regra já escrita em
  `EMBEDDED_PROMPTS.drpet`).

**Judge cross-vendor**: `claude-haiku-4-5` (Anthropic) — "judge da mesma família favorece os
irmãos; só o serving é centralizado no Google, não o eval" (corpo da issue #217). O código
(`compare/judge-provider.ts`) LANÇA se algum dia o modelo sob teste e o judge acabarem no mesmo
fornecedor, em vez de escolher outro modelo em silêncio.

**2 seeds**: cada modelo roda 2× com `seed` diferente (`compare/models-and-seeds.ts` —
`COMPARE_SEEDS = [1, 2]`), usando o campo REAL `seed` do `GenerateContentConfig` do
`@google/genai` (threading opcional em `GeminiChatProvider`, nunca usado pela produção). Se o
modelo com melhor nota mudar entre as duas seeds (`compare/run-compare.ts:rankingIsStableAcrossSeeds`),
é **ruído**, não veredito — a #217 pede para reportar assim, não decidir em cima disso.

**Teto de custo**: usa o MESMO subconjunto `smoke` que `eval:smoke` já usa (6 casos hoje —
`compare/cost-guard.ts:MAX_COMPARE_CASES`). 2 modelos × 2 seeds × 6 casos × (1 chamada do modelo +
1 do judge) = 24 chamadas pagas por lado, 48 no total. O teto barra ANTES de qualquer chamada se o
dataset crescer sem essa conta ser refeita de propósito.

**Falha alta, não silenciosa (#477)**: falta `GOOGLE_API_KEY` ou `ANTHROPIC_API_KEY` → o preflight
(`compare/preflight.ts`) lança listando TUDO que falta, antes de qualquer chamada. Resposta do
judge sem JSON parseável ou com nota fora de `[0,10]` → `compare/judge-rubric.ts` lança com o texto
cru, nunca "arredonda" para uma nota default.

O que este harness **não** cobre, de propósito: a rodada em si não foi executada por este agente
(chamada paga real, gate do Paulo) — só a fiação e as cercas com providers mockados. Também não
inclui o baseline `gemini-2.5-flash-lite` que a issue lista como "descartável": ele não está na
allowlist de `chat-provider.registry.ts`, e adicionar um id de modelo sem confirmar contra o
catálogo real (`GET /v1beta/models`) repetiria o defeito que o próprio registry documenta ter
acontecido com `gemini-3.1-pro`. Rodar o `eval:compare` de verdade e decidir o default do Dr. Pet
com o resultado fica para o gate do Paulo.

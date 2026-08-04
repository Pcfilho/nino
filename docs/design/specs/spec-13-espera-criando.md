# Spec 13 — A espera: o Nino criando

> Frida (Design Director) · 2026-07-22 · Alimenta a **#317** (ideia do Paulo). Componente base:
> `NinoGuide` (`docs/design/components/nino-guide.md`). Voz: `copy-voice-pt-br.md`.
> Poses: leva nova do Pesquisador, régua de asset do #302.

**O buraco que ela preenche.** Quando a Aconchego v2 matou o disco, o *loading* do reveal ficou
órfão: a spec-01 migrou a espera para "glow + sombra" como exceção legítima, e desde então a
tela mais longa do funil é a que tem menos desenho. A regra do pack já dizia *"espera nunca é
spinner"* — só que o substituto era shimmer, que informa **que algo carrega**, nunca **que algo
está sendo feito para você**. É a diferença entre um disco girando e alguém trabalhando.

**A tese:** a geração leva dezenas de segundos e custa dinheiro real. Esse tempo é o único
momento do funil em que o tutor está parado, esperando, com atenção inteira disponível. Hoje a
gente devolve um brilho. **Vamos devolver o anfitrião trabalhando.**

---

## 1. O que a tela é

Estado de espera da geração do cartoon, entre a confirmação da foto (#294) e o reveal (#280).

`NinoGuide` `stage` com **ciclo**: a pose e a fala mudam juntas, em sequência, enquanto o job
roda. É a mesma peça das outras telas — o que muda é que aqui ela tem mais de uma coisa a dizer.

> **Não é uma terceira variante.** `variant` governa **composição** (`inline` × `stage`); o ciclo
> é **comportamento**. Se comportamento virasse variante, a próxima combinação obrigaria
> `stage-ciclo-right` e o componente entra em explosão combinatória. **Ciclo é prop.**

---

## 2. O contrato do ciclo mora no componente

> **Migrado ao mergear o #312**, como esta spec prometeu: o contrato do ciclo (props `steps`/
> `stepIndex`, 2400ms por passo, crossfade 400ms, as duas cercas de 400ms/1200ms, Reduce Motion e
> a11y) é **capacidade do `NinoGuide`** e vive em **`docs/design/components/nino-guide.md` §2.5**.
> Capacidade tem uma casa só; esta spec fica com a **aplicação de tela**, do §3 em diante.

Uma coisa que era do contrato e **fica aqui**, porque é desta tela e não do componente: se/quando
o job expuser o **estágio real** (o pipeline tem três: leitura da foto → geração → recorte), a
tela passa `stepIndex` e a fala descreve **o que de fato está acontecendo**. Enquanto não expuser,
cicla por tempo. **É a diferença entre teatro e relatório**, e o custo é um campo no polling — a
ordem dos três passos do §4 já foi escolhida para casar com os três estágios.

## 3. Composição — e a densidade resolvida com conteúdo, não com contêiner

```
[ topo: 24pt ]
[ NinoGuide stage em ciclo — mascote 160pt + sombra + balão ]
[ 20pt ]
[ a FOTO DO TUTOR, moldura arredondada, ocupando o resto até a base ]
[ base: 24pt ]
```

**Por que a foto entra.** Três razões, e nenhuma é preencher espaço:

1. **É honesto.** O tutor vê a imagem exata que está sendo usada — a mesma que ele confirmou no
   #294. Espera com o insumo à vista é espera legível.
2. **Cria o "antes".** O reveal só é um prêmio se existiu um antes; hoje o tutor vê a foto,
   depois um brilho, depois o cartoon. Com a foto na tela de espera, o corte para o reveal vira
   comparação, e é de graça.
3. **Resolve a densidade sem inventar caixa.** É a lição do painel de recuperação do #280: quando
   a régua aperta, a tentação é embrulhar o conteúdo num contêiner de altura fixa — e o resultado
   é um buraco dentro de um cartão quase invisível.

**Densidade estimada** (viewport útil ≈759pt), com o bloco **ancorado no topo** e a foto em
`flex-1`: ocupação ≈**69%** · maior vão ≈**3%** (o gap de 20pt) · cauda ≈**3%** · topo ≈**3%**.
Passa nos quatro limites **sem exceção de beat** — e por isso **não reivindico beat aqui**.

> **Único caso em que vira tela-beat:** se a foto de origem não estiver disponível na tela (hoje
> ela está: o `dataUrl` vem do #294). Aí, e só aí, a tela é beat e o teto de vão sobe para 25% —
> **declarado agora, antes do build**, porque reivindicar beat no gate é escolher a régua pelo
> resultado.

**Superfície:** papel da tela. O `stage` **não** vai dentro de `muted`/card (decisão N1 do #312).

---

## 4. Copy — três falas, e nenhuma promete tempo

Regras da voz (`copy-voice-pt-br.md`) mais **duas específicas desta tela**:

- **Nenhuma fala promete tempo.** Nada de *"já vai"*, *"quase lá"*, *"só um segundo"*, *"falta
  pouco"*. A geração é assíncrona e pode demorar; promessa quebrada é a única coisa que o tutor
  lembra de uma espera. **A fala descreve o que está sendo feito, nunca quanto falta.**
- **A espera não escala emocionalmente.** Ciclo longo repete calmo. Nada de *"ainda estou
  tentando…"*, nada de pedido de desculpa antes de haver falha. A rampa de severidade (adendo
  §4.5) é para cuidado atrasado, não para espera — e `desculpas` só entra quando **houve** falha,
  na tela de erro que já existe.

| passo | pose | fala (pt-BR) | ≤90 |
|---|---|---|---|
| 1 | `pensando` | **duas variantes — ver §4.1** | 40 |
| 2 | `desenhando` | "Agora é o traço. Essa parte eu gosto." | 38 |
| 3 | `pintando` | "Tô caprichando nos bigodes." | 28 |

Falas curtas de propósito: elas são **lidas de relance, três vezes**, não estudadas uma vez.
Balão de 3 linhas num ciclo vira parede.

### 4.1 O passo 1 tem duas formas, e a escolha é automática (#345)

A redação original desta spec interpolava o nome do pet — **"Deixa eu olhar bem a carinha do
{nome}."** — e assumia o nome como garantido. Ele não é. O grill de onboarding (2026-07-22) moveu
a coleta do nome para **depois do reveal**: coletar durante a espera foi considerado e **recusado**
(a imagem pode ficar pronta no meio da digitação, e as duas saídas são ruins — interromper quem
digita, ou segurar o reveal esperando formulário). Virou lei: **durante a geração, só interação
interrompível sem perda.** Logo, no funil de **primeira geração o nome não existe**; em geração
**subsequente**, de pet já nomeado, ele existe.

Por isso o passo 1 tem **duas falas**, não uma substituindo a outra:

| condição | pt-BR | en |
|---|---|---|
| **sem nome** (1ª geração) | "Deixa eu olhar bem essa carinha." | "Let me take a good look at that little face." |
| **com nome** (subsequente) | "Deixa eu olhar bem a carinha de {nome}." | "Let me take a good look at {nome}." |

Regras:

- **Seleção automática** pelo nome estar disponível ou não. A tela **nunca** renderiza `{nome}`
  cru, nem frase truncada, nem "seu pet" no lugar do nome quando o nome existe (voz §1).
- **As duas variantes são neutras em gênero**, e é a mesma lei aplicada duas vezes. Sem nome,
  "essa carinha" serve a cão e gata sem supor "dele"/"dela" para um pet que o app ainda não
  conhece. Com nome, a preposição é **"de {nome}"**, não "do {nome}": a redação original desta
  spec dizia "do", e "a carinha do Mel" erra o gênero de toda pet fêmea — justo na fala em que o
  Nino está provando que prestou atenção nela. "de" é neutro e não muda a cadência.
- Chaves em `capture.generating.step1` (sem nome) e `capture.generating.step1Named` (com nome),
  pt e en, via `t()`. A chave de interpolação é `nome` **nos dois idiomas** — o call site é um só.
- **Passos 2 e 3 não mudam:** nenhum dos dois cita nome.

---

## 5. As poses (critérios de aceite do asset)

Família: **reaction** (escolhida pela tela), não expression — entram em `NINO_REACTIONS`, nunca
em `NINO_EXPRESSIONS`, que é o estado de evolução computado pelo backend (ADR 0007, #303).

1. **Invariantes de enquadramento** (régua vigente pós-#302, já na main — a redação anterior
   desta spec citava "altura ±2%", que foi **removida** por reprovar o `nino-desculpas` que já
   está na main), medidos no contorno alfa contra `nino-resting.png`:

   | # | invariante | tolerância | papel |
   |---|---|---|---|
   | 1 | linha de base | **±8px** | **primário** — reprova escala a partir de 1,81% |
   | 2 | centroide-x | **±20px** | secundário |
   | 3 | `min(Δesq, Δdir)` | **±8px** | secundário |
   | 4 | altura do corpo | **±10%** | *backstop grosso*, nunca critério fino |

   **Teto de gesto, e é o que mais importa para estas três peças:** extensão lateral é permitida,
   mas a pata do `guiando` já consome **73% do orçamento de centroide** (14,6px de ±20px) com um
   membro. **Gesto da ordem de 230px reprova por centroide**, mesmo com padding vazio de sobra.
   As poses de `desenhando` e `pintando` têm gesto por definição — quem renderiza precisa saber
   disso **antes**, não no gate.
2. **Legibilidade por silhueta a 160pt.** Adereço que só se lê pela textura interna não existe.
   Teste: recortada em preto sólido, ainda dá para dizer o que ele está fazendo?
3. **As três se distinguem entre si** — e esta é a que reprova peça bonita. Elas aparecem em
   sequência **no mesmo frame**, a cada 2.4s: silhuetas parecidas leem como *glitch*, não como
   progresso. Eixo sugerido: cabeça **baixa** (traço) × **alta** (pensar) × corpo **girado** com
   gesto largo (acabamento). Três direções de cabeça sobrevivem a qualquer tamanho.
4. **Sem linguagem de esforço:** nada de suor, aflição, testa franzida. A espera não é sofrimento
   do Nino, é prazer de fazer.
5. **Sem ampulheta, relógio ou barra no asset.** Progresso é da UI; o personagem não vira ícone
   de status.

*Nota de nomeação: o Paulo pediu `desenhando`/`pensando`/`escrevendo`. Proponho a terceira como
**`pintando`** — "escrevendo" num pipeline que gera imagem não descreve nada que aconteça, e
`pensando`→`desenhando`→`pintando` mapeia os três estágios reais (§2). Decisão dele no gate.*

---

## 6. Motion, Reduce Motion e a11y

- Entrada da tela: fade + rise 8pt, 250ms, mascote antes do balão (80ms) — igual ao componente.
- **Reduce Motion:** sem flutuação, sem rise. **O crossfade e a troca de passo permanecem** — a
  mudança de pose/fala é **conteúdo**, não enfeite: suprimi-la esconderia informação de progresso.
- A11y: o balão carrega o texto; o mascote segue oculto do VoiceOver. A cada troca de passo,
  **anunciar a nova fala** via região *polite* — para quem não vê, o ciclo é a única evidência de
  que o app está trabalhando.

---

## 7. Critérios de aceite

1. A espera **não aparece** para job que responde em menos de 400ms.
2. Uma vez visível, permanece **≥1200ms**, mesmo com resposta imediata.
3. Nenhum passo dura menos que 2400ms **por causa de outro passo** (só o sucesso corta).
4. Pose e fala trocam **juntas**, em crossfade de 400ms.
5. As três falas são as da tabela §4, via `t()`, pt e en, **nenhuma citando tempo restante** — e o
   passo 1 respeita as **duas variantes do §4.1**: personalizada quando o nome existe, sem nome
   quando não existe, **nunca** `{nome}` cru nem frase truncada.
6. As três poses passam nos invariantes do #302 e se distinguem entre si em silhueta a 160pt.
7. O `stage` renderiza **sobre o papel**, não dentro de `muted`/card — **recomendação, não
   cobrança: é a decisão N1 do #312 e só vira critério depois do gate do Paulo.**
8. A foto do tutor aparece abaixo do guia, em `flex-1` até a base.
9. Densidade D1-D4 dentro dos limites **sem** exceção de beat (`density-check.py`).
10. Reduce Motion: sem flutuação e sem rise; ciclo mantido.
11. Timeout/falha **não** é assunto desta tela: cai na tela de erro classe (b) que já existe.

**Segunda pergunta do review:** aguenta ficar ao lado de
[Finch — mascote com balão](../../../.context/mobbin/finch/home-balao-fala-big-hug.webp) e do
palco de espera do Tolan (`direction-aconchego-v2.md` §6b)?

---

## 8. Dívida declarada — **paga**

O §2 migrou para `docs/design/components/nino-guide.md` §2.5 ao mergear o #312, como prometido.

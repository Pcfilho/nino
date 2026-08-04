# Adendo Mascote-Guia — o Nino conduz as telas

> Frida (Design Director) · 2026-07-22 · Adendo ao `direction-pack-v1.md` §1 e à
> `direction-aconchego-v2.md`. **Alimenta a #296 (P0).** Nasce da reprovação dos três gates
> visuais do Paulo (#280 reveal, #294 confirmação de foto, #266 onboarding/carteira).
> Referência de composição: **Duolingo** — a montagem, não o estilo. Voz da copy:
> `copy-voice-pt-br.md` (#298). Assets: **#297**.
>
> **Este documento é para ser executado sem conversa.** Toda medida é número, todo critério é
> conferível no shot ou no código. Quem implementa é a Mel em Codex; se alguma linha aqui
> depender de me perguntar, ela está mal escrita e o defeito é meu.

## 0. O diagnóstico — e ele é meu pela terceira vez

Na v1 especifiquei o que era fácil de verificar e recebi um círculo. Na v2 consertei a
**matéria** — luz, moldura, forma orgânica, sombra de contato — e o Paulo devolveu de novo.
Reli os três feedbacks juntos e o padrão é único:

> **A Aconchego v2 desenhou o cenário e esqueceu o ator.**

Um app de companheiro digital cujo mascote não aparece nas telas em que o usuário precisa ser
guiado não é um app "simples": é um app **de ninguém**. As telas estão corretas, medidas,
conformes — e vazias de dono.

**Medi as quatro telas reprovadas** antes de escrever qualquer coisa (instrumento antes do
veredito, pack §1). Script reproduzível em `docs/design/tools/density-check.py`:

| tela | linhas com conteúdo | maior vão interno | vazio abaixo do último conteúdo | Nino na tela |
|---|---|---|---|---|
| **Erro do reveal** (#280) | **4.2%** | 3.3% | **31.3%** | ❌ |
| **Confirmação de foto** (#294) | 46.0% | **33.4%** | 0.4% | ❌ |
| **Carteira de vacinação** (#266) | 38.4% | 6.3% | **30.6%** | ⚠️ fora de posição |
| **Tcharam** (#280) | 51.3% | 7.7% | 16.9% | ❌ |

O erro do reveal tem **4.2% da tela ocupada**. Metade da altura é branco antes de começar a
falar. Não é "polish pendente" — é uma tela que não foi composta.

E há um detalhe que fecha o diagnóstico: **as duas frases que o Paulo chamou de "AI teller"
são minhas, palavra por palavra, escritas dentro de uma spec** — `"Não consegui mostrar o
cartoon agora — tenta de novo?"` e `"Confere se dá pra ver o focinho do seu pet direitinho —
é o que eu vou usar pra desenhar."` O travessão retórico entrou pela porta da frente, com
critério de aceite cobrando a copy *palavra por palavra*. Ver `copy-voice-pt-br.md`.

---

## 1. A lei nova

> ### Toda tela do funil tem um anfitrião.
> **Se a tela pede, explica, espera ou lamenta, o Nino está nela — e fala.**

Corolário 1 — **o Nino endereça, não decora.** Ele não é enfeite de canto: ele diz *a frase que
a tela precisa dizer*. Se não há o que dizer, ele não aparece.

Corolário 2 — **onde o pet do usuário é o protagonista, o Nino é coadjuvante e diminui**
(reveal: o cartoon é a estrela; o Nino entra pequeno, no canto, sem balão). Dois protagonistas
na mesma tela é o mesmo erro do disco: competir por atenção em vez de conduzir.

Corolário 3 — **o rosto é proporcional à consequência.** Contratempo que o usuário não desfaz
pede rosto; micro-erro reversível pede banner e nada mais (§4). Falha grande é onde o app mais
precisa de rosto — e falha pequena é onde ele mais precisa de discrição.

*Esta lei entra no pack §1. Junto com as duas anteriores fecha o tripé: **o critério evita o
errado · a referência exige o bom · o anfitrião faz a tela ser de alguém.***

---

## 2. `NinoGuide` — o componente

> **O contrato executável mudou de casa** (2026-07-22, ao mergear o #312): API, anatomia das duas
> variantes, cerca de espelhamento, motion, a11y e o ciclo de espera vivem agora em
> **`docs/design/components/nino-guide.md`**, a spec de colheita do componente. Onde este adendo
> divergir dela, **vale ela**.
>
> *Por que a poda:* duas casas são duas verdades — a lei do DS por colheita (pack §1, cerca 2) diz
> que a spec de componente **move** o normativo e deixa ponteiro, em vez de duplicá-lo. Eu já
> perdi um ciclo com a spec 01 mantendo o disco vivo em três seções depois de matá-lo em duas.
> **Este parágrafo é a dívida declarada no #312 sendo paga.**

O que **fica aqui**, porque é lei de composição do mascote e não contrato do componente: a
**âncora** (§2.3) e as **três faixas de tamanho** (§2.3b) — valem para qualquer mascote em
qualquer tela, inclusive onde não há `NinoGuide`.

### 2.3 Âncora — a regra que faltava, e é a que reprovou a carteira

> **O mascote nunca flutua: ele se apoia.** A base do mascote (patas) fica a **±4pt** da base
> da superfície que o suporta — sombra de contato, blob ou borda do bloco vizinho — e o
> **centroide da superfície de apoio fica no mesmo eixo vertical do mascote (±8pt)**.

Foi exatamente isso que faltou na carteira: o critério antigo pedia só *"a cabeça cruza a borda
superior do blob"*, e isso foi cumprido — mecanicamente. Mas a massa do blob ficou embaixo e à
esquerda do gato, que sobrou por cima, à direita. **Rompimento sem apoio não é composição, é
descolamento.** Critério mecânico satisfeito, tela errada — a minha assinatura de defeito.

### 2.3b As três faixas de tamanho — e por que o `NinoGuide` só cobre duas

A pesquisa achou **três** faixas, não duas, com a regra central *"o tamanho do mascote é
inversamente proporcional à decisão que a tela pede"* (40+ telas, `[firme]`): **decisão**
(~20-24%), **beat/transição** (~35-40%) e **hero/celebração** (~45-60%).

Os percentuais dele são estimativa de screenshot num viewport ≈390×844pt, declarados como
ballpark, e a base é a **largura** — largura do bounding box do mascote sobre a largura do
viewport (**confirmado pelo Pesquisador**). **As três faixas caem exatamente em cima dos
números que nós já tínhamos derivado por outro caminho:**

| faixa (pesquisa) | % × 390pt | número que já usávamos | de onde veio o nosso |
|---|---|---|---|
| decisão 20-24% | **78-94pt** | **88pt** (`inline`) | derivado em `components/nino-guide.md` §2.1 |
| beat 35-40% | **137-156pt** | **160pt** (`stage`) · **140-160pt** (spec 11) | spec 11, derivado da escala de presença |
| hero 45-60% | **176-234pt** | **180-190pt** (welcome) | spec 06 §2 |

O teste de sanidade contrário fecha: pela altura, as faixas dariam 169 / 295 / 380pt — 88pt seria
~10% de um viewport de 844, pequeno demais até para vinheta de canto, e o mascote **hero** do
welcome ficaria **menor** que o `inline`, contradizendo os shots.

**Duas escalas independentes convergindo é o melhor sinal que eu podia ter de que os números
estão no lugar:** ele leu 40+ telas de outros apps, nós derivamos 88/160/180-190 da nossa própria
escala de presença, e os intervalos se sobrepõem nos três degraus. Isso não valida o *desenho* —
valida a **proporção**, que é o que a régua de tamanho precisa acertar.

**Por que o `NinoGuide` tem só dois variants, mesmo com três faixas:** a terceira faixa é
**celebração pura, sem fala** — e sem fala não é guia, é mascote. Ela já tem casa: `NinoMascot`
usado direto, como fazem o welcome (180-190pt) e a spec 11 (140-160pt). **A fronteira do
componente é o balão:** tem fala → `NinoGuide`; não tem → `NinoMascot`. Isso mantém o `stage`
com um papel só (o beat/contratempo, que sempre fala) em vez de dois.

## 3. Mapa por tela — onde o Nino aparece, com que cara e o que fala

**Normativo.** Cada linha é requisito. Copy final em `resources.ts` (pt + en); as frases abaixo
são o pt-BR canônico e já nascem sob as regras de voz (`copy-voice-pt-br.md`).

| tela | variante / âncora | reaction | fala (pt-BR) |
|---|---|---|---|
| **Onboarding welcome** | já existente, mascote 180-190 centrado | `happy` | mantém |
| **Captura — pré-câmera** | `inline`, esquerda, **acima** da moldura de captura | `guiando` | "Mira no focinho. É dali que eu tiro a cara dele." |
| **Confirmação de foto** (#294) | `inline`, esquerda, **acima** da prévia | `duvida` | "Essa mesma? Dá pra ver bem o focinho?" |
| **Gerando** | `stage`, centrado, acima do skeleton | `resting` | "Tô desenhando. Leva uns segundinhos." |
| **Reveal / tcharam** (#280) | **peek**: mascote **72pt** no canto inferior-esquerdo do bloco do herói, **sem balão** | `celebrating` | — (a tela já tem título; o Nino só reage) |
| **Reveal — erro** (#280) | `stage` — **contratempo de sessão, classe (b)** §4 | `desculpas` | "Foi mal! Não consegui carregar o cartoon. Bora tentar de novo?" |
| **Empty states** (spec 03) | mantém `EmptyState` (mascote 112) | `resting` ou `guiando` conforme tabela da spec 03 | copy da spec 03 |
| **Carteira de vacinação** (#266) | `inline`, esquerda, no topo da lista | `guiando` | ver §5 |
| **Falha de rede/servidor com espera perdida** | `stage` — classe (b) | `desculpas` | "Foi mal! Deu ruim aqui do meu lado." |
| **Validação de campo, foto recusada, retry automático** | **banner §4.2 — sem mascote** | — | [o que aconteceu] + [como resolver] |

**Reveal — por que peek e por que sem balão:** o cartoon do pet é o pico do funil e não divide
palco com ninguém (corolário 2). Um Nino de 72pt no canto do bloco do herói, `celebrating`, dá
presença de marca sem competir; um balão ali roubaria a leitura da imagem que o usuário esperou
para ver. **O que o reveal ganha de identidade não vem do mascote grande — vem dos stickers no
rating** (§4 da spec 01, agora destravado).

### 3.1 O rating do reveal — destravado, é para construir agora

A spec 01 §4 já especifica stickers no lugar do 👍/👎, **condicionado à #265**. A #265 fechou:
os dez PNGs estão em `apps/mobile/assets/emoji/`. **A condição caiu — o critério está ativo e o
👍/👎 na tela passa a ser desvio.**

| resposta | asset | rótulo |
|---|---|---|
| positiva | `nino-emoji-coracao.png` | "A cara dele!" |
| negativa | `nino-emoji-pensativo.png` | "Não ficou" |

Sticker a **~48pt**, **sem pílula cinza** atrás, rótulo **12** `ink-soft` embaixo. Selecionado =
*spring pop* 1→1.12→1 + escala e elevação mantidas; o outro cai a **40%** de opacidade.
**Sem halo** (a peça já tem borda creme die-cut; halo pêssego atrás dá dois halos concêntricos).
Auto-submit no coração. As pílulas cinzas do shot atual saem.

---

## 4. Padrão de estado de erro — **duas classes**, e a fronteira é a reversibilidade

> **Correção de rota (pesquisa do Pesquisador, `docs/research/mascot-composicao-tela.md` §3).**
> A primeira versão desta seção dizia *"não existe estado de erro sem rosto"*. Está **errado**, e
> por um motivo que me interessa: a Duolingo reserva o rosto para o contratempo de **peso** e
> deixa o micro-erro inteiramente sem personagem
> ([banner de resposta errada, sem mascote](https://mobbin.com/screens/4788d081-7de7-42f6-b381-65fb77618bb9)
> · `duolingo-inlesson-incorrect-banner-no-mascot.webp`). **Um gato triste de 160pt reagindo a
> um campo de formulário inválido é desproporcional à falha — e dramatizar falha pequena é o
> oposto do ADR 0007.** Eu tinha acabado de escrever uma lei que produziria fadiga de reação do
> personagem. Ela cai; entra a do Pesquisador, que é melhor.

### 4.1 O teste de fronteira (uma pergunta)

> **"Desfaz-se com o próximo toque, na mesma tela, sem o usuário perder nada?"**
> **Sim → banner, sem mascote.** · **Não → tela dedicada, com rosto.**

O critério **não** é "houve um erro": é o **peso e a reversibilidade da consequência**.

| classe | no Nino | tratamento |
|---|---|---|
| **(a) Micro-erro em fluxo** | campo obrigatório vazio · data inválida · peso fora de faixa plausível · foto muito escura recusada no picker · autosave que vai retentar sozinho | **banner, ZERO mascote** |
| **(b) Contratempo de sessão** | a geração do cartoon falhou · o upload morreu depois da espera · a sessão expirou no meio do plano · o plano não pôde ser criado | **tela dedicada, `NinoGuide` `stage` + `desculpas`** |

**O erro do reveal é (b)** — e é por isso que o Paulo tem razão em pedir rosto ali: o usuário
esperou pela geração, o resultado não veio, e nenhum toque desfaz a espera. **A taxonomia e o
gate do Paulo concordam nessa tela**, o que é a melhor validação que a fronteira podia ter.

### 4.2 Classe (a) — banner de micro-erro

```
[ ▍ ícone  texto em uma linha ]     ← barra lateral 3pt + SF Symbol + texto
```

| item | valor |
|---|---|
| fundo | `muted` (`#F1ECE4`) |
| barra lateral | **3pt** em `destructive` (`#D9695A`), altura cheia, à esquerda |
| ícone | SF Symbol `exclamationmark.circle.fill` **16pt** em `destructive` |
| texto | **15/21** Nunito em `foreground` (escala fechada; a redação anterior pedia 14/20, fora da escala — ver §5.3) — grafite, nunca `destructive` como cor de texto (`#D9695A` sobre `#F1ECE4` dá ~3.2:1 e reprova AA) |
| raio | 14 + `borderCurve: 'continuous'` · padding 10/12 |
| posição | **colado no campo/bloco que causou**, nunca no topo da tela |
| copy | **[o que aconteceu] + [como resolver]**, uma frase. Nunca "Oops!" sozinho, nunca sem ação. |
| motion | fade 150ms, sem rise, sem haptic |

**A cor existe** — é o que o Paulo pediu ao dizer "botões sem cor" — mas ela mora na barra e no
ícone, não no texto, porque texto tem que passar em AA.

### 4.3 Classe (b) — tela de contratempo, com rosto

```
[ NinoGuide variant="stage" expression="desculpas" message=<o que houve + o que fazer> ]
[ CTA PRIMÁRIO laranja full-width — a ação de recuperação ]
[ saída em ghost, sem contorno ]
```

| item | regra |
|---|---|
| **rosto** | `NinoGuide` `stage` com `desculpas`, mascote sozinho e centralizado. |
| **quem erra** | **o Nino assume**, nunca o usuário (ADR 0007). "Foi mal! Não consegui…" — jamais "Você precisa…", "Falha ao…", "Ocorreu um erro". |
| **copy** | reconhece **e já entrega o próximo passo**; zero linguagem de culpa; sem *over-apologizing* (um "foi mal", não três). |
| **botão primário** | **`primary` laranja, full-width, gradiente `primary-gradient-start`→`primary`** — nunca `muted`, nunca cinza. |
| **por que o laranja é legítimo aqui** | a regra de 1 CTA laranja por tela continua valendo: neste estado o CTA principal da tela **não renderiza** (lei "elemento de suporte some com o suportado"), então o laranja está livre e pertence à recuperação. |
| **saída** | segunda ação em `ghost`. Máximo duas ações. |
| **sem** | ícone de alerta ⚠️, vermelho `destructive` (aqui o peso vem da pose, não da cor), fundo branco chapado, travessão na copy. |

**Sobre a sobriedade desta tela:** ela é, de propósito, a mais sóbria do conjunto — o silêncio
ao redor do mascote é o que dá peso ao momento. **Isso não é licença para o vazio que reprovou
os gates**: lá havia 4.2% de ocupação e *nenhum rosto*; aqui há um mascote de 160pt, uma fala e
uma ação. A régua §6 continua valendo, e o piso D1 se cumpre **tendo rosto**, jamais enchendo a
tela de chips para bater número.

### 4.4 Empty state não é erro (e pode não ter mascote)

Confirmado pela pesquisa: zero-state pede pose **ativa/antecipatória**, nunca triste — "nada
aqui ainda" não é falha de ninguém
([Duolingo](https://mobbin.com/screens/58194859-0d5d-4d7f-8260-f3fc3aaf9bd2) ·
[Finch, só texto](https://mobbin.com/screens/34c05a4c-b45e-4df0-9927-6590b43a0934)). Vazio é
convite, erro é desculpa — **o estado de erro nunca reusa o `EmptyState`**, e o `EmptyState`
nunca usa `desculpas`.

*Nota: a pesquisa mostra que "sem mascote nenhum, só texto" é alternativa igualmente válida no
zero-state. Nós ficamos com o mascote (spec 03) — mas por escolha de identidade declarada, não
por falta de alternativa. Registro para não parecer que a opção não existia.*

### 4.5 Rampa de severidade — adotada como mecânica, ainda sem tela

A pesquisa documenta a escalada **cor + pose juntas** (resignado → preocupado → urgente,
[montagem 4-up](https://mobbin.com/screens/4336d2a4-365d-4d06-a380-b2836ff5f5f2)). **Adotamos a
mecânica, não o tom** — a copy de push do Duolingo é passivo-agressiva por design e contraria o
ADR 0007; o paralelo de tom continua sendo o Finch, que nunca pune. Nenhuma tela do rework atual
usa a rampa: ela entra quando existir superfície de cuidado atrasado, e **a spec daquela tela
terá que citar este parágrafo e o gate anti-punição**.

---

## 5. Recomposição da carteira de vacinação

Feedback literal: *"Carteira de vacinação mal montada: Nino fora de posição, tela vazia, pouca
info, muito atrito."* São quatro defeitos e três causas distintas.

### 5.1 O que está errado, medido

1. **Nino fora de posição** — §2.3: o blob tem a massa embaixo-esquerda e o gato sobra em cima-direita.
2. **Tela vazia** — 30.6% da altura é branco depois do último conteúdo.
3. **Pouca info** — a tela mostra título, subtítulo e um convite. **Zero informação sobre vacinas.**
4. **Muito atrito** — o único caminho é "Adicionar vacina" → formulário em branco, e o tutor precisa saber de cor o que o pet toma.

### 5.2 A virada: a carteira **nasce preenchida com o plano**, não vazia

O erro conceitual é tratar a carteira como uma **lista** (que começa vazia) em vez de um
**documento** (que já vem com as linhas impressas). Carteirinha de papel não vem em branco: vem
com os campos, e o que falta é o carimbo.

**Estado inicial passa a ser: as vacinas de núcleo da espécie, já listadas, com status
"não registrada".** O tutor **confirma**, não cria.

| espécie | linhas iniciais | fonte |
|---|---|---|
| **Cão** | **Polivalente (núcleo CDV/CAV/CPV-2)** · **Antirrábica** | WSAVA VGG 2024, via `docs/research/care-defaults-especie-fase.md` §1 |
| **Gato** | **Tríplice felina (núcleo FPV/FHV-1/FCV)** · **Antirrábica** | WSAVA VGG 2024, idem |

Isso mata os quatro defeitos de uma vez: a tela ganha informação real, deixa de ser vazia, o
atrito cai de "lembrar e digitar" para "tocar e confirmar", e o Nino ganha o que dizer.

> **Cerca:** as linhas são **checklist de núcleo**, não prescrição — o disclaimer CFMV já
> vigente no app cobre, e a copy nunca diz "seu pet precisa tomar", diz "costuma entrar no
> núcleo". Nada de data sugerida sem registro: status inicial é **"não registrada"**, sem
> vermelho, sem alarme (ADR 0007).

### 5.3 Anatomia (NORMATIVO)

```
[header nativo — back label "Saúde", nunca "(tabs)" (#247)]
[título 28 Quicksand bold: "Carteira de vacinação"]
[NinoGuide inline · guiando · "Já deixei o núcleo do {nome} anotado. Marca o que ele já tomou."]
[LISTA — uma linha por vacina de núcleo:
   [tile 46pt radius 14, cor da família preventivo]
   [nome da vacina 17 semibold + subtítulo 12 ink-soft com o status]
   [chevron]
 ]
[divisória hairline]
[linha-ação "Adicionar outra vacina" — ghost com SF Symbol plus, NÃO pílula laranja]
```

| item | valor |
|---|---|
| card da lista | fundo `card`, raio **22** + `borderCurve: 'continuous'` |
| tipografia da linha | nome **17 semibold** · status **12** `ink-soft` — **da escala fechada 28/22/17/15/12**, nunca número inventado |
| linha | altura mín **64pt**, alvo de toque cheio, 1 alvo por linha (`accessibilityRole="button"`) |
| tile | **46pt**, raio **14**, família **preventivo** (mesma tabela da spec 12) |
| status "não registrada" | texto `ink-soft` + dot **neutro** — **nunca** `destructive` nem âmbar |
| status registrada | texto com a data + dot `mint` ("em dia") |
| CTA | **nenhuma pílula laranja nesta tela**: com a lista preenchida, não há convite solto — a ação mora em cada linha (regra "estado vazio come o botão solto", agora pelo avesso: **lista cheia come o CTA**) |

> **Correção 2026-07-22, e o defeito é meu — quatro vezes, não duas.** Esta tabela pedia *"nome 16
> semibold + subtítulo 13"*, e **16 e 13 não existem na escala do Nino**. O build do #266 usou a
> escala real e ficou **mais conforme que a spec**.
>
> Eu ia registrar isto como segunda ocorrência (a primeira foi o "13" da spec-06, emendado no
> #268). Escrevi a cerca mecânica para não haver terceira — e **na primeira execução ela achou
> mais duas que eu não sabia que existiam**: o banner do §4.2 pedia texto *14/20* e o CTA da
> spec-02 pedia *texto 20*. Quatro ocorrências em quatro documentos diferentes deixa de ser
> distração e é **padrão: ao redigir anatomia eu invento o número em vez de ler a escala**, porque
> escrevendo tabela a cabeça está no ritmo do texto, não no sistema.
>
> **A lição do instrumento é a que importa:** eu tinha uma amostra de 2 e uma teoria; a cerca
> devolveu 4 e a mesma teoria — mas só porque ela mede, eu sei que agora é zero. Cerca:
> `docs/design/tools/spec-type-scale.py` (cobertura estreita de propósito: só número em contexto
> tipográfico declarado, para não virar ruído e acabar desligada).
>
> **E existe uma cerca gêmea, no código, que eu não sabia que existia** (achado do Sherlock):
> `tokens.js` **sobrescreve a escala do Tailwind** — `3xl`→28, `2xl`→22, `xl`/`lg`/`base`→**17**,
> `sm`→15, `xs`→12. **O app não consegue expressar 16, 14 ou 20 por classe.** Isso explica por que
> o build do #266 saiu mais conforme que a spec: a Mel não tinha como escrever 16 nem que quisesse.
> As duas camadas se completam e nenhuma sozinha basta — a minha impede o número de **entrar no
> documento**, a do `tokens.js` impede o número de **sair na tela**. O buraco que sobra entre elas
> é o valor arbitrário (`text-[16px]`), que o Tailwind aceita e nenhuma das duas pega: é o caminho
> que um número inventado percorreria se saísse de uma spec para dentro de um componente.

### 5.4 O empty state real desta tela

Só existe um caso de vazio de verdade: **espécie desconhecida** (pet sem espécie no cadastro).
Aí sim `EmptyState` com `guiando`, e a ação é completar o cadastro — não adicionar vacina.

---

## 6. Régua de densidade — "muito espaço vazio" vira número

Quatro métricas, medidas no screenshot com `docs/design/tools/density-check.py`, ignorando 6%
do topo (status bar) e 2% da base (home indicator):

| # | métrica | limite |
|---|---|---|
| **D1** | **ocupação vertical** — % das linhas úteis que contêm conteúdo | **≥ 25%** |
| **D2** | **maior vão interno** — maior faixa contínua sem conteúdo entre o primeiro e o último conteúdo | **≤ 12%** da altura |
| **D3** | **cauda morta** — vazio abaixo do último conteúdo | **≤ 18%** da altura |
| **D4** | **topo morto** — vazio acima do primeiro conteúdo | **≤ 12%** da altura |

### Por que estes números, e a honestidade sobre eles

Calibrei contra as quatro telas reprovadas, e a régua **separa as duas reclamações diferentes do
Paulo** — que é o teste que me convenceu de que ela mede a coisa certa:

| tela | D1 | D2 | D3 | D4 | veredito |
|---|---|---|---|---|---|
| Erro do reveal | 4.2% ❌ | 3.3% ✅ | 31.3% ❌ | 50.3% ❌ | **reprova em 3** |
| Confirmação de foto | 46.0% ✅ | **33.4% ❌** | 0.4% ✅ | 4.3% ✅ | **reprova em D2** — o buraco no meio |
| Carteira | 38.4% ✅ | 6.3% ✅ | **30.6% ❌** | 2.9% ✅ | **reprova em D3** — a cauda |
| Tcharam | 51.3% ✅ | 7.7% ✅ | 16.9% ✅ | 6.5% ✅ | **passa** |

O tcharam passa — e é correto que passe: a reclamação dele **não foi vazio**, foi identidade
("não aparecem os stickers de reaction"). Uma régua de densidade que reprovasse o tcharam
estaria medindo gosto, não espaço.

**Limite honesto:** os cortes vêm de quatro telas, não de uma amostra. O **D3 é o mais frágil** —
passa o tcharam por 1.1 ponto percentual. Se uma tela futura reprovar em D3 e estiver visivelmente
bem composta, o número está errado, não a tela: revisa aqui e registra o caso. *A régua é
instrumento, e instrumento se afere (pack §1).*

**D2 é o mais importante e o menos óbvio:** a confirmação de foto tem 46% de ocupação — número
saudável — e mesmo assim lê como tela vazia, porque um terço dela é um buraco contínuo no meio.
**Ocupação total não captura buraco.** Por isso são quatro métricas e não uma.

### 6.1 A exceção da tela-beat — declarada antes, nunca no review

O Pesquisador levantou a contradição certa: telas de **beat/transição** têm um vão vazio
**grande e deliberado** entre o mascote+bolha e o CTA — respiro de ritmo, não descuido. Aplicada
igual, a minha D2 reprovaria uma tela bem composta.

**A exceção existe, com trava:**

> Uma tela declarada **beat** na sua spec pode exceder D2 até **25%**, desde que (i) exista
> **um único** vão acima de 12% — dois buracos é descuido, não ritmo —, (ii) ele fique **entre o
> bloco do mascote e o CTA**, e (iii) D1, D3 e D4 sejam cumpridos normalmente.

**A trava é a declaração prévia:** só vale se a spec da tela disser "esta é uma tela-beat"
**antes** do build. Não se reivindica beat no gate para escapar da régua — que é a mesma
disciplina do centroide: *escolher a régua pelo resultado que ela dá é o defeito que a régua
existe para impedir.*

**Nenhuma das quatro reprovadas é beat.** As três em rework são telas de decisão ou de conteúdo
(confirmação, carteira) e uma de contratempo (erro do reveal). O único beat do conjunto é o
**tcharam** — que passa na régua estrita, sem precisar da exceção. A exceção nasce, então, sem
nenhum caso vivo: é para a spec 11 (Hoje all-done) e para as celebrações futuras.

---

## 7. Lista fechada de reactions — input da #297

O enum `NinoExpression` (`packages/shared/src/contracts/nino-evolution.ts`) tem hoje
`resting · happy · celebrating`, com um PNG 1024×1024 por valor em `apps/mobile/assets/mascot/`.
**Passa a ter seis.** Três assets novos, e cada um existe porque uma tela específica quebra sem
ele — nenhum "seria bom ter":

| valor novo | tela que exige | direção de arte |
|---|---|---|
| **`duvida`** | confirmação de foto (#294) | **cabeça inclinada ~12° + assimetria de orelha** (sinal de silhueta), olhos abertos, boca pequena com meio-sorriso fechado. **Pergunta, não desconfiança** — nada de sobrancelha franzida nem olhar suplicante (lê preocupação, e insinuar que a foto tem problema *antes* de o usuário decidir é juízo que a tela não pode emitir). *(Emenda 2026-07-22: a redação anterior pedia "olhar semicerrado", copiado da taxonomia da pesquisa. Errado para o nosso uso — a peça renderiza a **88pt** na variante `inline`, e micro-expressão de olho não sobrevive à redução. **Pose de reaction se especifica por silhueta, não por micro-expressão**, porque silhueta é o que resiste à escala de uso.)* |
| **`desculpas`** | **contratempo de sessão, classe (b)** do §4 — nunca micro-erro | **corpo levemente encolhido, uma pata caída**, orelhas baixas, cabeça inclinada pra baixo, olhar pra frente. **Assume a culpa sem drama** — tristeza contida, jamais lágrima ou choro (ADR 0007: o app não faz chantagem emocional). |
| **`guiando`** | captura, carteira, empty states | **pata estendida à frente em ~45°, gesto legível na silhueta**, orelhas eretas, olhar adiante. É o Nino mostrando o caminho — e **precisa se distinguir de `duvida` à distância**, porque as duas aparecem em telas vizinhas do funil (captura → confirmação). Gesto tímido junto ao queixo **não serve**: some a 88pt e colide com a `duvida`. |

### 7.2 As peças escolhidas (2026-07-22) e a régua que quase reprovou a certa

Os três candidatos aprovados: **`duvida-1`** (enquadramento pixel-idêntico às referências) ·
**`desculpas-3`** · **`guiando-wide-clear-point`**.

**O caso que mudou a régua.** O Pesquisador mediu os candidatos de `guiando` pelo bounding box e
encontrou o que parecia um dilema: a peça de gesto claro dava 57.6% de largura contra 41.1% das
referências (+40%), e a peça "comportada" dava 45.5% mas com gesto ilegível. **Ele recusou
decidir sozinho, e fez certo — o dilema não existia.**

| | resting (ref) | tight-subtle | **wide-clear-point** |
|---|---|---|---|
| altura do corpo | 878 | 879 | **882** (+0.5%) |
| linha de base | 69 | 68 | **69** |
| margem esquerda | 261 | 261 | **261** |
| largura da cabeça | 311 | 311 | **312** |
| centroide-x | 500 | 509 | **515** |
| *bbox largura* | *41.1%* | *45.5%* | *57.6%* |

**O gato tem o mesmo tamanho nas três.** O que cresceu foi só o bbox, porque a pata avança 169px
dentro dos 342px de margem direita que estavam **vazios** em todas as referências. E o
`NinoMascot` usa `contentFit: contain` sobre o **canvas de 1024**, não sobre o bbox do conteúdo —
mesmo canvas, mesmo fator de escala; a altura de 882 contra 878 é a prova.

**A régua era minha e media a coisa errada:** "mesma escala e enquadramento" mistura *o tamanho
do personagem* com *o quanto um membro alcança dentro do vazio*. Por isso virou os três
invariantes acima. **Se ele tivesse obedecido a régua antiga, a régua errada teria vencido a peça
certa** — e eu só perceberia no gate.

**Mesma lição no `desculpas`:** o bbox de altura caiu 6pp e parecia encolhimento — mas
**esquerda, base e centroide ficaram idênticos**. Não encolheu: **abaixou a cabeça.** Altura não
distingue postura de escala; **enquadramento distingue**. *É o ΔE76 × ΔE2000 do #266 outra vez —
quando o número e o olho discordam, o suspeito é o instrumento.*

> **Nota de instrumento (2026-07-22):** a primeira redação desta seção propunha **área de alfa**
> como a métrica que resolvia o caso do `desculpas` — e resolve, ali. Mas o censo dos seis assets
> mostrou que ela quebra no `guiando` (**106,6%**, a pata estendida *adiciona* área) pelo mesmo
> motivo que a altura quebra no `desculpas`. **As duas medem o corpo, e a pose move o corpo por
> desenho.** A régua canônica passou a medir só enquadramento — ver **§7.3**.

**Cercas de produção (mesmo pipeline dos três atuais):**
- PNG **1024×1024 RGBA**, fundo transparente, **âncora de pose/corpo travada pelo `resting`** — muda a expressão e o gesto, nunca a identidade do gato siamês.
- **Invariantes de escala — a régua mede o ENQUADRAMENTO, não o corpo** (emenda 2026-07-22; ver
  §7.2 e §7.3). Todos medidos contra `nino-resting.png` como âncora, com o contorno alfa:

  | | invariante | tolerância | papel |
  |---|---|---|---|
  | 1 | **linha de base** (vazio abaixo do último pixel) | **±8px** | **primário** |
  | 2 | **centroide-x** | **±20px** | secundário |
  | 3 | **a menor das duas margens laterais** — `min(Δesq, Δdir)` | **±8px** | secundário |
  | 4 | **altura do corpo** | **±10%** | *backstop grosso*, nunca critério fino |

  **Extensão lateral para dentro do padding é permitida e não conta como mudança de escala.**
- Sem sombra assada no asset (a sombra de contato é da UI — `components/nino-guide.md` §2.2 e §3.2).
- Entrega em `apps/mobile/assets/mascot/nino-<valor>.png`, preservando a API do `NinoMascot` (#197): a única mudança de código é o `MASCOT_SOURCES` e o enum no `@nino/shared`.

**Não pedir agora** (registrado para não voltar como pergunta): `bravo`/`raiva` — o app nunca
repreende, e o emoji de raiva do set já ficou sem uso pelo mesmo motivo. `dormindo` — existe
como emoji (`nino-emoji-sono`) e nenhuma tela de corpo inteiro precisa.

**Considerado e adiado — reactions como ESTÁGIOS.** O Pesquisador achou de passagem o mecanismo
secundário do Finch (Micropets: ovo → rachaduras → choca) e sugeriu pensar as reactions como
estágios progressivos em vez de troca de humor. **Não agora, e a razão é de escopo:** estas três
são **funcionais** — cada uma existe porque uma tela quebra sem ela, e nenhuma comunica passagem
de tempo. Progressão por estágios é linguagem de **evolução**, que no Nino já tem dono (a
evolução do mascote por cuidado real, `nino-evolution.ts`) e merece decisão própria, não um
carona numa issue de assets de erro. Fica registrado como ideia viva para a evolução, com a
referência no commit do Pesquisador.

### 7.3 Por que a régua mede enquadramento, e não corpo

**A primeira redação desta emenda errou de grandeza, não de tolerância.** Ela mandava medir
**altura do corpo ±2%** — e reprovava o `nino-desculpas.png`, que já estava aprovado e na `main`.
Não era tolerância apertada demais: é que **altura e área são grandezas que a pose move por
desenho**. Abaixar a cabeça encolhe a altura; estender uma pata aumenta a área. Uma régua de
escala construída sobre elas mede a pose e chama de tamanho.

Censo completo dos seis assets da `main`, contorno alfa (limiar 16), contra o `resting`:

| asset | Δ base | Δ centroide-x | `min(Δesq, Δdir)` | Δ altura | Δ área |
|---|---:|---:|---:|---:|---:|
| `resting` | 0 | 0,0 | 0 | 0,00% | 100,0% |
| `happy` | 0 | −0,0 | 1 | −0,11% | 99,4% |
| `celebrating` | +1 | −0,1 | 1 | 0,00% | 99,5% |
| `duvida` | 0 | −0,4 | 0 | +0,68% | 99,3% |
| `guiando` | 0 | **+14,6** | 0 | +0,57% | **106,6%** |
| `desculpas` | +1 | +3,7 | 1 | **−6,96%** | 100,5% |

A **base** e a **margem menor** têm amplitude de **1px nos seis**. As duas colunas de corpo variam
**7-8%** — e variam nas peças opostas (`desculpas` na altura, `guiando` na área), que é a prova
de que o defeito é da grandeza: **as duas falham, em direções contrárias, pelo mesmo motivo.**

**Uma cerca sobre o centroide, porque ele é o único com folga curta:** a pata do `guiando` move o
centroide **14,6px**, isto é, **73% do orçamento de ±20px** com um só membro estendido. Gesto
lateral da ordem de **230px** (contra os 168px deste) reprova por centroide — mesmo havendo
padding vazio de sobra e mesmo a prosa acima dizendo que extensão lateral é permitida. Quem
desenhar gesto mais amplo que o `guiando` precisa saber disso antes de renderizar, não no gate.

**A base não é a métrica frouxa; é a mais apertada que temos.** Uma escala homotética do canvas
de 1024 desloca o último pixel em **4,42px por 1% de escala** (o pé do `resting` está a 442px do
centro). Logo **base ±8px reprova escala a partir de 1,81%** — mais apertado que o `±2%` de
altura que ela substitui, e **imune a postura**, porque abaixar a cabeça não levanta os pés.

**Por que a margem lateral (3) não é opcional.** A base sozinha tem um ponto cego: uma escala
ancorada *na linha do chão* (o gato cresce com os pés plantados) não move a base nem o centroide,
e passaria pelo backstop de altura até 10%. A margem lateral fecha exatamente esse buraco — no
mesmo cenário, a margem menor anda `250 · (s−1)`, ou seja **reprova a partir de 3,2%**. Os dois
juntos cobrem as duas âncoras plausíveis de escala; qualquer um sozinho, não.

A forma `min(Δesq, Δdir)` é deliberada e substitui "a margem oposta ao gesto": **não exige
julgar de que lado está o gesto** — critério mecânico não deve ter pergunta subjetiva na porta.
Um gesto lateral move uma das margens (o `guiando` come 168px da direita) e a outra segura;
uma mudança de escala move as duas. Limitação conhecida e aceita: uma pose que estenda membros
**para os dois lados** reprovaria aqui e precisaria de dispensa explícita — nenhuma das seis faz
isso, e o dia em que uma fizer, o `centroide-x` continua sendo a segunda opinião.

**Altura fica como backstop grosso (±10%), nunca como critério fino** — pega uma peça
grosseiramente fora de tamanho sem opinar sobre postura. O `desculpas`, a −6,96%, passa com 3
pontos de folga.

**Área de alfa sai da régua.** Foi cogitada como substituta da altura (o `desculpas` dá 100,5%,
que é o resultado certo) e **não sobrevive ao censo**: o `guiando` dá **106,6%**, porque a pata
estendida *adiciona* alfa. Uma tolerância larga o bastante para admitir o `guiando` (~7%) deixaria
passar um gato 3% maior de verdade. Área e altura falham pelo mesmo motivo, em direções opostas.

### 7.1 As duas famílias de asset — não confundir

| família | onde vive | uso | quem escolhe |
|---|---|---|---|
| **Mascote corpo inteiro** | `assets/mascot/` (6 PNGs) | `NinoMascot` / `NinoGuide` — o Nino **presente** na tela | `expression` |
| **Sticker emoji die-cut** | `assets/emoji/` (10 PNGs) | fichas de UI — rating do reveal, reações pontuais | asset direto |

Sticker não substitui mascote e mascote não vira sticker. O reveal usa **as duas**: mascote peek
`celebrating` no canto + stickers `coracao`/`pensativo` no rating.

---

## 8. Critérios de aceite consolidados

Para o rework das três telas reprovadas. Cada item é conferível no shot ou no diff.

### Todas as telas do rework
- [ ] **D1 ≥ 25% · D2 ≤ 12% · D3 ≤ 18% · D4 ≤ 12%** (§6), medidos com `density-check.py` no shot final; números colados no PR.
- [ ] **Zero travessão retórico** em qualquer string nova ou tocada (`copy-voice-pt-br.md`).
- [ ] Todo texto via `t()`, pt + en.
- [ ] Onde há `NinoGuide`, ele vem do componente único — nenhuma tela monta mascote + balão à mão.

### Confirmação de foto (#294)
- [ ] `NinoGuide` `inline` com `duvida` acima da prévia, mascote **88pt**, balão com a fala do §3.
- [ ] O buraco de 33.4% morre: a prévia da foto cresce para ocupar o vão (largura do conteúdo, altura até **56%** da área útil) **ou** o bloco de ações sobe. **D2 ≤ 12%** é o juiz.
- [ ] A lógica de trava de duplo toque e o teste por mutação **não mudam** (aprovados no review).

### Reveal (#280)
- [ ] **Rating com stickers**: `coracao`/`pensativo` a 48pt, sem pílula, rótulo 12 embaixo, selecionado com pop + 40% no outro, **sem halo**. **Zero 👍/👎 na tela.**
- [ ] Nino **peek** 72pt `celebrating` no canto inferior-esquerdo do bloco do herói, sem balão, sem sobrepor o focinho do cutout.
- [ ] Subtítulo usa o **nome do pet** ("Esse é o {nome} em cartoon"), não "seu pet".
- [ ] Estado de erro montado pelo padrão **§4.3 (classe b)**: `NinoGuide` `stage` + `desculpas` + **CTA laranja full-width** + saída ghost. **Nenhum botão `muted`.**
- [ ] `queryByTestId('rating-block')` nulo no estado de erro (trava herdada da spec 01 §7).

### Carteira de vacinação (#266)
- [ ] Lista de núcleo pré-preenchida por espécie (§5.2), status inicial **"não registrada"** em neutro.
- [ ] `NinoGuide` `inline` `guiando` no topo da lista.
- [ ] **Nenhuma pílula laranja** na tela com a lista preenchida.
- [ ] `headerBackTitle` explícito ("Saúde"), nunca "(tabs)" (#247).
- [ ] Empty state só no caso de espécie desconhecida (§5.4).

### Regressão de âncora (onde houver mascote sobre blob)
- [ ] Base do mascote a **±4pt** da base da superfície de apoio **e** centroide da superfície no eixo do mascote **±8pt** (§2.3) — vale para o `EmptyState` e para o welcome.

### Proporcionalidade do rosto (vale para o app inteiro, daqui em diante)
- [ ] **Nenhum micro-erro reversível invoca o mascote** (§4.1): validação de campo, foto recusada e retry automático usam o banner §4.2. Um `desculpas` de 160pt sobre campo inválido é desvio, mesmo que "fique bonito".

---

## 10. Referências de acabamento (lei do pack §1 — tela nomeada e linkada)

Todas verificadas e commitadas em `docs/research/mascot-refs/2026-07-21-mobbin/` pelo
Pesquisador, com o doc de análise em `docs/research/mascot-composicao-tela.md`.

| o que sustenta | referência | arquivo local |
|---|---|---|
| micro-erro **sem** mascote | [Duolingo — banner de resposta errada](https://mobbin.com/screens/4788d081-7de7-42f6-b381-65fb77618bb9) | `duolingo-inlesson-incorrect-banner-no-mascot.webp` |
| contratempo **com** rosto | [Duolingo — unit failed](https://mobbin.com/screens/0ee296cd-79ad-4c5c-b188-667df8c0b605) | `duolingo-unit-failed-sad-owl-slumped.webp` |
| pose de dúvida | [Duolingo — foundations failed](https://mobbin.com/screens/7dc64df4-4baf-4b46-b948-d90199f45151) | `duolingo-foundations-failed-owl-resigned-snail.webp` |
| empty state em pose ativa | [Duolingo — read your first story](https://mobbin.com/screens/58194859-0d5d-4d7f-8260-f3fc3aaf9bd2) | `duolingo-empty-state-read-first-story-active-pose.webp` |
| empty state **sem** mascote (alternativa) | [Finch — no micropets yet](https://mobbin.com/screens/34c05a4c-b45e-4df0-9927-6590b43a0934) | `finch-empty-state-text-only-no-mascot.webp` |
| rampa de severidade (mecânica) | [Duolingo — montagem 4-up](https://mobbin.com/screens/4336d2a4-365d-4d06-a380-b2836ff5f5f2) | `duolingo-streak-color-ramp-montage-4up.webp` |
| celebração hero | [Duolingo — longest streak](https://mobbin.com/screens/782148f1-dc4f-417e-a5a8-aff0af83418d) | `duolingo-longeststreak-share-hero-mascot.webp` |

**Refs herdadas da Aconchego v2**, que seguem valendo para material e luz: Apple Journal,
Wolt, Tolan, Gentler Streak, Yami (`direction-aconchego-v2.md` §6b).

**A segunda pergunta do review** (*"aguenta ficar ao lado da referência?"*) para as três telas
do rework é contra a linha de cima: erro do reveal × *unit failed*, confirmação × *tela de
decisão com mascote de canto*, carteira × *empty state em pose ativa*.

## 11. Duas notas da pesquisa que não são desta issue, mas ficam registradas

- **Economia do app não usa o mascote** (`[firme]`): gemas, XP, moeda e afins ficam com ícone
  neutro no centro. **Tradução para nós: o paywall e qualquer tela de plano/preço não levam
  Nino.** O mascote é vínculo, não vendedor — e isso protege a neutralidade emocional que o
  produto promete. Vale como cerca prévia para a spec 05.
- **Alternativa simbólica de baixa excitação** (Headspace, `[provável]`): um símbolo
  antropomorfizado (sol sorridente) em vez do personagem nomeado, para telas calmas
  ([ref](https://mobbin.com/screens/b63e2a78-b109-4a51-b103-32e40e641f5a)). Fica anotado para
  superfícies noturnas/de repouso do Nino, se existirem — mais discreto que acordar o mascote.

---

## 9. O que este adendo NÃO faz

- **Não muda a paleta nem propõe token novo.** Tudo sai de `tokens.js` vigente.
- **Não reabre a direção Aconchego v2** (luz, moldura, matéria seguem valendo) — acrescenta o ator ao cenário.
- **Não decide os três arquétipos do onboarding** (aconchegante/curioso/animado não comunicarem o que influenciam é revisão de produto, issue própria do Paulo).
- **Não toca no `(tabs)` app-wide** (#247 é issue própria); aqui só a carteira declara o seu.

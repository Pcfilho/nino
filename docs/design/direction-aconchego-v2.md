# Direção — Aconchego v2: do simples ao aconchegante

> Frida (Design Director) · 2026-07-21 · Resposta à crítica de direção do Paulo no gate dos
> PRs #266 e #280. Alimenta emendas às specs **01** (reveal), **03** (empty states) e **06**
> (onboarding/captura), e um princípio novo no `direction-pack-v1.md` §1.
> Gate: como sempre, o Paulo por screenshot. Esta direção não substitui o gate — ela existe
> porque o gate funcionou.

## 0. A crítica, na íntegra

> *"Tá muito simples, eu quero um design realmente aconchegante e bonito, e não simples,
> fugindo do óbvio. Temos stickers emoji do Nino — por que não usar eles em vez de emojis
> para avaliar e mostrar reactions? Por que o Nino tem que estar toda vez dentro de um
> círculo simples? Não conseguimos trabalhar com Skia, Reanimated e outros tipos de SVG,
> gradients, para dar mais vida às telas?"*

## 1. Diagnóstico — e ele é sobre as minhas specs, não sobre os builds

As telas saíram simples porque **eu especifiquei o que era fácil de verificar**, e beleza é
exatamente o que não sobrevive a essa tradução.

Olhe o que escrevi na spec 01: *"disco circular radial `peach-highlight` → `brand-peach`"*.
É uma frase perfeitamente conferível — dá para medir o raio, o par de tokens, o ΔE. E foi
construída com fidelidade quase perfeita (medi: ΔE2000 0.23 no centro, 0.80 na borda). O
problema é que **círculo é a forma que a gente escolhe quando está redigindo um critério, não
quando está desenhando uma imagem.** O build me deu exatamente o que eu descrevi.

Hoje eu escrevi seis leis de processo. Todas tornam as specs mais **conferíveis**. Nenhuma
torna as telas mais **bonitas**. Esse é o buraco que a crítica acertou, e ele é meu.

## 2. A lei que faltava

> **O critério evita o errado; a referência exige o bom.**
>
> Toda spec de tela passa a carregar, além dos critérios observáveis, uma **referência de
> acabamento**: uma tela real, nomeada e linkada, ao lado da qual o resultado tem que
> aguentar ficar. Critério é piso; referência é alvo. Sem ela, "não está errado" vira
> sinônimo de "está pronto" — e foi assim que chegamos a telas corretas e mornas.

Regra de uso: a referência não é para copiar, é para **calibrar o nível**. No review de
conformidade eu passo a perguntar duas coisas — *cumpre os critérios?* e *aguenta ficar ao
lado da referência?*

## 3. As três alavancas, por ordem de retorno

O erro intuitivo aqui seria **adicionar elementos**. Não é isso: o que separa "simples" de
"aconchegante e caro" quase nunca é quantidade, é **luz, moldura e matéria**.

### 3.1 Luz — o fundo deixa de ser papel chapado

Hoje o fundo do app é `background` liso (e no reveal, um gradiente sutil de duas paradas).
Referência-alvo: **[Apple Journal](https://mobbin.com/screens/faf4592e-fdbd-4dca-8880-7a9b20e636ae)**
— fundo creme que aquece para âmbar/pêssego na base, com o objeto emocional luminoso por
cima. É o registro exato de "aconchegante e caro", e é da Apple, o que também resolve o
requisito de parecer nativo. Ver também **[Calm](https://mobbin.com/screens/4474e961-cf7e-487f-a6ca-901d78878527)**
(gradiente de malha ocupando a tela inteira, zero elementos).

Direção: o fundo dos **palcos emocionais** (reveal, Hoje, empty states cheios) passa a ser um
**gradiente quente de tela inteira**, com o calor concentrado embaixo e à direita, como luz de
fim de tarde entrando de lado. Não é decoração: é o que faz o papel parecer papel iluminado em
vez de papel escaneado.

### 3.2 Moldura — o círculo morre

O disco resolveu um problema real (o cutout flutuava sem chão) com a solução mais óbvia
possível. Três padrões substituem o círculo único, cada um com seu domínio:

| Padrão | Como é | Onde usar | Referência |
|---|---|---|---|
| **A. Cena** | o pet ganha um *lugar*: céu em gradiente + chão sugerido, sem contêiner | reveal (ambição) · Hoje all-done | [Tolan](https://mobbin.com/screens/aa36dd2f-98c3-4a72-81ea-6c983e2bf6c4) · [Gentler Streak](https://mobbin.com/screens/442e3bd8-7503-4976-937f-a1e5d8e43939) |
| **B. Blob que o sujeito ROMPE** | forma orgânica assimétrica; a cabeça/orelhas **cruzam a borda** da forma | empty states · onboarding | [Yami](https://mobbin.com/screens/31b56f38-b907-4c9e-995a-e7859d50210d) |
| **C. Sem moldura + sombra de contato** | nenhuma forma atrás; elipse de sombra suave sob o pet + leve glow | **reveal (padrão novo)** | [Wolt](https://mobbin.com/screens/a05a8ded-ff51-4404-b3b7-5ee68da6d852) |

**O achado que decide o reveal:** o padrão **C resolve de graça o defeito A1 do #280.** Medi
que o recorte gerado tem a base **chapada** — 100pt de corte reto no peito, idêntico em todas
as colunas. Esse corte só é visível *porque existe um disco sólido atrás dele*: geometria
brigando com geometria. **Sem disco, com sombra de contato, o corte reto some** — o pet lê como
alguém atrás de uma superfície. Um problema cancela o outro.

**A regra geral que fica** (enunciado corrigido pela pesquisa de fundamento):

> **Ou o sujeito rompe a moldura, ou a moldura vira palco.** O que está banido não é *conter o
> personagem* — é a **moldura chapada e neutra**. Ou uma orelha cruza a borda (profundidade por
> silhueta), ou a forma deixa de ser fundo e vira lugar, com luz, chão e camadas (profundidade
> por cena). O [Tolan](https://mobbin.com/screens/aa36dd2f-98c3-4a72-81ea-6c983e2bf6c4) contém
> o mascote e funciona, porque o contêiner é cena. O nosso disco não era nem uma coisa nem
> outra.

**E na celebração, a moldura sai.** 5 de 6 apps de referência abandonam qualquer contêiner no
pico (Duolingo, Opal, Yazio, Fabulous, Nibble) — o momento alto é justamente onde o personagem
ocupa a tela. Junto com isso: **confete não é padrão.** Virou ruído de categoria; só entra
onde a celebração for rara o bastante para merecer (a spec 11 já dizia isso do afterglow, e
agora vale como regra).

### 3.4 Fronteira de escopo — matéria no conteúdo, chrome nativo

Isto é limite, não preferência. A HIG do iOS 26 orienta a **não** assar sombras próprias e
fundos sólidos em cards e chrome, porque o sistema já renderiza profundidade nativamente — e
o Liquid Glass levou correção pública de legibilidade **duas vezes** (toggle "Tinted" no 26.1,
"Reduce Bright Effects" no 26.4 beta). **Fontes** (via `docs/research/fundamento-simples-vs-aconchegante.md`,
onde a cadeia de citação está montada, e `docs/design/native-ios-liquid-glass.md`, o doc de
plataforma da casa): [Apple Developer Forums — thread do recuo](https://developer.apple.com/forums/thread/811219) ·
[MacRumors — críticas ao Liquid Glass](https://www.macrumors.com/2025/09/17/ios-26-liquid-glass-critiques/) ·
[Gulf News — "Tinted" no 26.1](https://gulfnews.com/technology/companies/apple-yields-tinted-control-in-ios-261-beta-4-tones-down-liquid-glass-after-backlash-1.500315176).
Traduzindo para nós:

- **Conteúdo** (fundo de palco, mascote, reveal, celebração, empty states): grão, gradiente
  quente e sombra de contato — o território desta direção.
- **Chrome** (tab bar, nav bar, sheets, headers): **nativo, sem efeito assado.** Continua valendo
  o mapa de glass do pack §4 e o `FloatingSurface` como porta única.
- Todo efeito de matéria respeita **Reduce Transparency** e **Increase Contrast**.

### 3.5 Por que confio nesta direção: a Apple reverteu o flat

A hipótese "luz, moldura e matéria > quantidade de elementos" não é gosto meu — o **iOS 26
inteiro** foi reconstruído sobre *hierarchy through depth*, com a profundidade vindo do
**comportamento da luz** (lensing, specular, sombras adaptativas); a orientação da HIG é
*abraçar profundidade com elevação e sombra* e *pensar em camadas*.
Fonte primária: [Apple Newsroom — "a delightful and elegant new software design"](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/);
o encadeamento com a HIG está em `docs/research/fundamento-simples-vs-aconchegante.md`
(marcado `[firme]` lá) e em `docs/design/native-ios-liquid-glass.md`.
**Nota de honestidade de citação:** as frases da HIG estão aqui como **paráfrase atribuída**,
não entre aspas — a versão anterior deste parágrafo trazia texto verbatim atribuído à Apple
sem página linkada, e a lei da casa ("link morto = critério morto") vale ainda mais para link
ausente. Quem precisar da letra exata vai à HIG do iOS 26; o que sustenta a direção aqui é o
fato, que a fonte primária cobre. A prova visual mais econômica é o
[Gentler Streak / Steps](https://mobbin.com/apps/gentler-streak-ios): um glow radial quente e um
número ocupam a tela inteira — nenhum elemento a mais, e não há nada de "simples" nela.

### 3.3 Matéria — grão

Minha hipótese, e é a que eu mais quero testar: **o que faz um app quente parecer caro é
textura**, não elementos. Um grão de papel de 3-5% sobre a tela inteira muda a percepção de
"achatado/gerado" para "impresso/feito", e é barato.

**Receita (corrigida pela pesquisa de fundamento — `docs/research/fundamento-simples-vs-aconchegante.md`):**

1. **Assar o grão no asset de fundo, por padrão.** Custo de runtime **zero**. É o caminho
   principal, não o plano B.
2. **Overlay só onde o fundo é dinâmico** (gradiente animado, foto). Aí: tile **64-128px**,
   opacidade **0.03-0.06**, `pointerEvents="none"`, `renderToHardwareTextureAndroid`, e
   **nunca animado pela JS thread**.
3. **Medir Debug GPU Overdraw em Android baixo** antes de aceitar qualquer overlay.

**Por quê a cautela:** overlay translúcido de tela inteira é *overdraw* real no Android
(composição alpha por pixel) — os próprios docs do RN citam este caso e recomendam
`renderToHardwareTextureAndroid`. Não existe benchmark público de RN medindo esse custo em
fps; a orientação vem dos docs aplicados por analogia. Por isso a receita termina em **meça**.

**Bônus que muda o cálculo:** ruído sutil **cura banding de gradiente** — que é exatamente o
defeito que faz fundo quente parecer barato no Android. O grão não é só acabamento; é o
conserto do gradiente que a §3.1 pede.

## 4. Rating com stickers do Nino — **descondicionado**

A spec 10 §3 já mapeou o par e o deixou *"condicionado ao gate de arte"*. O Paulo
descondicionou; passa a valer:

- **"A cara dele!"** → sticker **coração** · **"Não ficou"** → sticker **pensativo**
  (`pensativo` e não `triste`: é feedback, não drama — cerca de voz da spec 10 §2).
- **Sai a pílula cinza.** O sticker aparece **sem chip**, a ~**48pt**, com o rótulo 12
  `ink-soft` embaixo. Pílula neutra atrás de um sticker é o tipo de contêiner que o Paulo
  está chamando de óbvio; e a regra de 1 pílula laranja por tela fica ainda mais limpa.
- **Seleção** = o sticker escolhido dá um *spring pop* (scale 1 → 1.12 → 1) e **fica maior e
  ligeiramente elevado**; o não-escolhido cai para 40% de opacidade. Auto-submit no coração
  continua (spec 01 §4). **Sem halo atrás** — a primeira redação desta seção pedia um halo
  radial `peach-highlight` (~64pt, alpha ~0.5), e os assets do #287 mostraram por que não: as
  peças do set têm **borda creme de recorte** (die-cut), correta para destino de sticker pack.
  Halo pêssego atrás de peça que já tem borda creme = **dois halos concêntricos**, e isso lê
  sujo. O realce passa a ser da própria peça: escala e elevação. *(Corrigido antes de virar
  código; a spec 01 §4 já está com o enunciado novo — esta linha estava atrasada em relação
  a ela, e duas verdades vigentes é exatamente o que este PR existe para não deixar acontecer.)*
- **Reduce Motion:** sem pop; a seleção é só escala/elevação estáticas + opacidade.

**Dependência dura:** isto exige os assets do set no bundle — **issue #265**, que passa a ser
pré-requisito do rating. Enquanto ela não fechar, o 👍/👎 continua vigente: melhor emoji
provisório do que sticker faltando.

## 5. Stack visual — o que dá para fazer HOJE e o que exige Skia

Já temos, instalados e subusados: **`react-native-svg` 15**, **`expo-linear-gradient`**,
**Reanimated 4**, **`expo-image`**, **`expo-glass-effect`**.

**Onda 1 — sem nenhuma dependência nova** (cobre, na minha estimativa, a maior parte da
crítica):

- gradiente quente de tela inteira: `expo-linear-gradient` em camadas + um radial de
  `react-native-svg` por cima (o "sol" de canto);
- sombra de contato: elipse com `RadialGradient` em SVG (não `shadowRadius` — sombra de
  sistema é cinza, a nossa tem que ser quente);
- blobs orgânicos: `<Path>` SVG, e animáveis via Reanimated;
- grão: PNG de ruído em tile;
- micro-momentos (pop do sticker, halo, respiração do mascote): Reanimated, que já usamos.

**Onda 2 — só o que Skia entrega e o resto não:**

| Recurso | SVG + Gradient hoje | Skia |
|---|---|---|
| Gradiente linear/radial | ✅ | ✅ |
| **Mesh gradient** (malha, tipo Journal) | ⚠️ só aproximação por camadas | ✅ nativo |
| **Grão/ruído procedural** | ❌ **não existe caminho vetorial** (ver abaixo) | ✅ shader |
| **Grão ANIMADO** | ❌ impossível | ✅ |
| **Blur de conteúdo arbitrário** | ❌ (filtros SVG são limitados em RN) | ✅ |
| Morph de path | ⚠️ manual | ✅ |

**Correção importante à primeira versão desta direção:** a receita clássica de ruído na web é
`<feTurbulence>`, e **`react-native-svg` não a suporta** — está na lista oficial de *"not
supported yet"* do `USAGE.md`. Ou seja: **sem Skia, grão só existe como PNG. E grão animado
não existe de forma alguma.** A recomendação abaixo continua a mesma, mas o fundamento é mais
estreito do que eu escrevi: não é "há várias alternativas vetoriais", é "há uma, e é bitmap".

**Recomendação (mantida):** *não* adotar Skia agora. Fazer a Onda 1 e o grão **assado no
asset** (§3.3), com critério de saída explícito: se o grão estático não entregar a sensação de
matéria, ou se precisarmos de grão **animado**, ou se o mesh gradient em camadas ficar visivelmente
pior que o de malha — abrimos spike do Skia com escopo restrito a **mesh gradient + grão**.
Custo a pesar nessa hora: dependência nativa (o dev client já existe por causa do Clerk, então
Expo Go não é perda nova), MB de binário e superfície de bug.

Dito de forma direta: **a resposta para "não conseguimos trabalhar com SVG e gradients?" é
sim, conseguimos, e ainda não trabalhamos.** Seria constrangedor comprar Skia antes de usar o
que já está instalado — mas o dia em que quisermos matéria *viva* (grão que respira, malha que
se move), o Skia é o caminho, não um capricho.

### 5b. Micro-interações — não começar do zero

**@reactiive_** mantém 110+ animações RN open source na **stack idêntica à nossa**
(Reanimated + Gesture Handler + Skia). É a biblioteca de partida para o pop do sticker, a
coreografia do reveal e a celebração — copiar de quem já resolveu vale mais que inventar.
Vigilância de médio prazo, sem ação hoje: ele sinaliza **React Native WebGPU** como terceiro
caminho de render além de SVG/Skia, o que pode mudar a moldura desta decisão. E há armadilhas
de animação mapeadas na **new architecture** (estamos em RN 0.85) — vale ler antes de brigar
com um bug de motion, não depois.

## 6. O que muda em cada spec (as emendas)

| Spec | Muda |
|---|---|
| **01 — reveal** | disco sai; entra sombra de contato + glow quente (§3.2 C); fundo vira gradiente quente de tela inteira (§3.1); rating vira sticker (§4) |
| **03 — empty states** | blob deixa de ser círculo: forma orgânica **rompida pelo mascote** (§3.2 B); tints continuam com peso equivalente (a lei do #271 não muda) |
| **06 — onboarding/captura** | blobs de ambiente ganham forma orgânica e assimetria; o mascote do welcome rompe o blob |
| **pack §1** | entra a lei da **referência de acabamento** (§2) e a regra **o sujeito rompe a moldura** (§3.2) |

Critérios observáveis correspondentes vão escritos em cada spec — porque, como este dia
inteiro provou, **o que não está no critério não existe**. A diferença é que agora cada uma
leva também a referência: critério para não errar, referência para não parar no morno.

## 6b. Banco de referências de acabamento

A lei nova (§2) exige uma referência por spec de tela, e o custo de escolher é pesquisa. Este
banco existe para que a escolha seja de catálogo, não de expedição. Fonte:
`docs/research/fundamento-simples-vs-aconchegante.md` (com links) e `mascot-framing-textura-skia.md`.

| Referência | O que ela ensina | Candidata a |
|---|---|---|
| **Gentler Streak / Steps** | luz como interface inteira — um glow e um número | 11 (Hoje), 12 (Saúde) |
| **Gentler Streak / Go Gentler** | anti-punição expressa em UI, não só em copy | 02 (dose), 08 (estados) — casa com ADR 0007 |
| **Tolan / celebração** | moldura como palco (contêiner que é cena) | 02, celebrações |
| **Opal / home** | mascote habitando um lugar real | 11 (Hoje) |
| **Yazio / celebração** | sujeito rompendo a borda da própria tela | 02 (dose), milestones |
| **Poolsuite FM** | matéria — o extremo do espectro de textura | calibrar o grão (§3.3) |
| **Alan** | colina de papel + arcos pêssego, **paleta quase idêntica** ao Aconchego Morno | 03, 05, 06 |
| **Apple Journal** | fundo quente + objeto emocional luminoso | 01 (reveal) ✅ já adotada |
| **Wolt** | personagem assentado por sombra, sem moldura | 01 (reveal) ✅ já adotada |
| **Yami** | sujeito rompendo a forma orgânica | 03 (empty) ✅ já adotada |

O **Alan** merece nota: é a referência mais próxima da nossa paleta que apareceu, o que a torna
a mais perigosa também — proximidade convida a cópia. Serve para calibrar **nível de
acabamento**, não para emprestar composição.

## 6c. Apêndice — os blobs, desenhados (para ninguém ter que inventar)

Eu escrevi "blob orgânico assimétrico em `<Path>` SVG" e **não dei nenhuma forma**. Isso é a
armadilha deste documento inteiro repetida por mim: instrução sem asset vira o que o
framework oferece de graça, e o que o framework oferece de graça é um círculo. Então aqui
estão as formas, prontas.

Quatro paths, normalizados a `viewBox="0 0 100 100"` (escale para o tamanho que a spec pedir).
Todos começam no topo e fecham sozinhos; as curvas foram conferidas e **não estouram o
viewBox**.

```
blob-a — EmptyState, tint pêssego (razão raio máx/mín 1.33) — REDESENHADO 2026-07-21
M 50 4 C 61.26 4.17, 73.90 22.49, 79.61 32.69 C 85.33 42.88, 93.59 63, 88.11 72
C 82.62 81, 62.41 85.17, 50 85 C 37.59 84.83, 19.4 80.17, 13.63 71
C 7.85 61.83, 9.3 41.17, 15.36 30 C 21.42 18.83, 38.74 3.83, 50 4 Z

blob-b — EmptyState, tint menta (1.28)
M 50 10 C 62.99 9.67, 85.51 16.83, 90.7 26.5 C 95.9 36.17, 87.96 56.58, 81.18 68
C 74.39 79.42, 60.68 94.83, 50 95 C 39.32 95.17, 23.3 80.08, 17.09 69
C 10.88 57.92, 7.28 38.33, 12.76 28.5 C 18.25 18.67, 37.01 10.33, 50 10 Z

blob-c — onboarding, sálvia topo-esquerda (1.33)
M 50 2 C 60.03 2.52, 70.83 17.89, 78.15 27.55 C 85.46 37.22, 95.74 50.42, 93.87 60.01
C 92 69.61, 76.69 81.7, 66.92 85.14 C 57.15 88.57, 45.22 84.86, 35.25 80.63
C 25.28 76.41, 9.99 69.16, 7.1 59.79 C 4.22 50.42, 10.8 34.07, 17.94 24.44
C 25.09 14.81, 39.97 1.48, 50 2 Z

blob-d — onboarding, menta baixo-direita (1.40)
M 50 13 C 61.69 12.25, 84.06 18.5, 88.97 27.5 C 93.88 36.5, 85.94 55.42, 79.44 67
C 72.95 78.58, 60.68 96.5, 50 97 C 39.32 97.5, 20.56 80.83, 15.36 70
C 10.16 59.17, 13.05 41.5, 18.82 32 C 24.6 22.5, 38.31 13.75, 50 13 Z
```

**O critério mecânico que torna "orgânico" conferível:** a **razão entre o raio máximo e o
mínimo do contorno é ≥ 1.25**. Círculo é 1.00; estes ficam entre 1.28 e 1.40. Abaixo de 1.25 a
forma volta a ler como disco amassado, acima de ~1.6 vira mancha. *(Este é um critério
**mecânico** — número seco é a ferramenta certa aqui, ao contrário do peso visual do tint, que
é perceptual. As duas leis convivendo, cada uma no seu lugar.)*

**A régua (emenda 2026-07-21 — achado do Sherlock no #266, e o número seco estava nu):**

> **Raio medido a partir do CENTROIDE DE ÁREA da forma**, amostrando o **contorno** (as curvas,
> não os pontos de controle) — não a partir do centro do `viewBox`.

Sem essa linha o critério não era conferível, era **negociável**: a mesma forma passa ou reprova
conforme a origem que se escolhe. Medido nos quatro paths, a diferença não é acadêmica —
`blob-a` dava **1.31 pelo centro do `viewBox`** e **1.223 pelo centroide**, ou seja, reprovava
pela régua que eu não tinha declarado. *É a minha própria lei do critério perceptual batendo em
mim pelo outro lado: lá o erro foi dar número onde cabia objetivo; aqui foi dar número **sem
dizer com que régua**. Número seco só é ferramenta certa quando vem com o instrumento.*

**Por que o centroide e não o `viewBox`:** o centroide é **intrínseco à forma** — não muda se
alguém reenquadrar o path. O centro do `viewBox` é extrínseco e **gamificável**: basta desenhar
uma forma encostada num canto do quadro para ganhar razão alta de graça, sem nenhuma
assimetria real. Escolher a origem pelo resultado que ela dá seria o mesmo defeito de novo, uma
casa acima.

**Consequência assumida:** com a régua declarada, o `blob-a` original reprovava — e ele é
justamente o **default** do `EmptyState` (`tint = 'peach'`), ou seja, a forma mais usada do app
era a mais redonda das quatro. Redesenhei em vez de afrouxar o piso ou trocar a régua: a
cintura superior-direita foi puxada 10% para dentro, por **homotetia da tripla
controle–âncora–controle** (preserva a colinearidade, então não nasce quina no ponto) e **sem
tocar na tangente do topo**, que é exatamente onde o mascote rompe a borda. Resultado
verificado: razão **1.329** pelo centroide (1.342 pelo `viewBox`), contorno simples sem laço,
área 62% do círculo do quadro — dentro da família dos outros três (61-66%). As razões dos
quatro nesta seção agora estão **todas expressas pela régua declarada**, e por isso mudaram de
valor sem que as formas b/c/d mudassem de desenho.

**Regras de uso:**
- Os dois blobs de uma mesma tela usam **paths diferentes**, não o mesmo path em duas cores —
  senão é uma forma em dois tons, que é o que a spec 06 já proíbe.
- Rotacionar/espelhar um path para variar é legítimo; **redimensionar não-uniformemente não**
  (achata a curvatura e denuncia a origem geométrica).
- O alpha de cada tint continua governado pela lei do peso perceptual (spec 03 §2): peach
  ~0.32 · mint ~0.22 como referência, equilíbrio conferido no shot.

## 7. Sequenciamento (sugestão ao Maestro)

1. **#265 (assets do emoji)** vira pré-requisito — destrava o rating.
2. Onda 1 nas duas telas já em voo (#280 reveal, #266 empty states), que estão abertas
   esperando esta direção.
3. Spike do grão em tile, com A/B por screenshot no gate do Paulo.
4. Skia só se o spike falhar, e com escopo escrito.

# Spec 01 — Reveal do cartoon (o momento "uau")

> Frida (Design Director) · 2026-07-20 · Spec 1 da fila do Direction Pack v1 (§5).
> Alimenta a **#231**. Referências: protótipo `aconchego-morno-v2-final.html` (s4),
> `SingleReveal.tsx` (estado atual), ADR 0002 (aha-first), ADR 0007 (anti-punição
> recalibrada), `docs/design/native-ios-liquid-glass.md`, canon `docs/product/monetization.md`.
> Gate final: screenshot aprovado pelo Paulo antes do merge (como toda tela).

> **Referência de acabamento (Aconchego v2):**
> [Apple Journal — "Very Pleasant"](https://mobbin.com/screens/faf4592e-fdbd-4dca-8880-7a9b20e636ae)
> pelo fundo quente e pelo objeto emocional luminoso · [Wolt](https://mobbin.com/screens/a05a8ded-ff51-4404-b3b7-5ee68da6d852)
> pelo personagem assentado por sombra, sem moldura. O reveal tem que aguentar ficar ao lado
> dessas duas. *Critério evita o errado; referência exige o bom.*

## 0. Pré-condição (herdada da #231 — inegociável)

Validar com **geração real** (não `dev-generate`) que a imagem do cartoon renderiza no
reveal. Se o bug do stub da Lupa se confirmar em produção, vira P0 separada ANTES de
qualquer item desta spec. Nada abaixo faz sentido sobre uma moldura vazia.

## 1. Objetivo e métricas

A tela é o pico do funil do hook (aha-first, ADR 0002): ela **É** a celebração — o cartoon
é o protagonista, o app é o palco. Tudo nesta spec serve a três números (norte do hook,
`nino-v1-scope.md` §6): conclusão foto→avatar **>70%** · share **>25%** · rating interno no
pico (M23). PostHog já instrumentado (`portrait_revealed`, `rating_prompted`, share flow).

> **Emenda 2026-07-21 (pós-conformidade do PR #280):** esta spec foi a primeira construída
> ponta-a-ponta a partir de um documento meu, e o resultado virou régua para as outras.
> **Tudo que estava em número ou frase observável foi construído com fidelidade alta**
> (glow, tamanhos, contagem/stagger das partículas, gating do confete no `onLoad`, copy de
> erro palavra por palavra); **nada que vivia só no bloco de anatomia do §2 foi construído**
> — gradiente de fundo, título, subtítulo e "Refazer foto" simplesmente não existem na tela.
> O caso mais puro: o §7 pedia que os tokens fossem *adicionados a `tokens.js`*, e foram —
> `paper-warm` está lá com um comentário descrevendo um gradiente que não existe em lugar
> nenhum. O §2 vira **normativo**, o §3 resolve a contradição dos sparkles e o §7 passa a
> cobrar **uso**, não declaração. O erro é meu, o diagnóstico saiu da própria construção.

## 2. Anatomia da tela (de cima pra baixo)

> **NORMATIVO** — cada linha é requisito, não ilustração do resultado.

```
[fundo: gradiente quente de TELA INTEIRA (emenda Aconchego v2) — `background` no topo,
   aquecendo para `paper-warm` na base, mais um radial de canto (`peach-highlight`, alpha ~0.35,
   inferior-direito) que faz a luz vir de lado, não de lugar nenhum + 2 sparkles ✨ posicionados]
[título 28 Quicksand bold: "Tcharam! ✨"]
[subtítulo 15 Nunito ink-soft: "Esse é o {nome} em cartoon"]
[HERO 240–260pt — **sem moldura** (emenda Aconchego v2):
   cutout do cartoon (contentFit contain), assentado por uma SOMBRA DE CONTATO:
   elipse ~150×26pt sob as patas, radial quente `brand-peach`→transparente, alpha ~0.35
   + glow ambiente atrás do pet (radial `peach-highlight`, ~1.4× a altura do cutout, alpha ~0.5)]
[barra de ações (compartilhar · salvar) ABAIXO do herói — emenda do gate 2026-07-22, ver §2c]
[rating compacto (1 linha): "Ficou a cara dele?" + os dois stickers do §4
   — 👍/👎 enquanto a #265 não puser os assets no bundle]
[CTA ÚNICO laranja full-width: "Ver o que eu posso fazer pelo {nome}" — emenda 2026-07-25, §4a]
[texto-botão muted: "Refazer foto"]
```

### Decisões de anatomia
- **~~Disco + glow~~ → sombra de contato + glow (emenda Aconchego v2, 2026-07-21).** A versão
  anterior desta spec pedia um disco circular sólido atrás do cutout. Ele resolvia o problema
  certo — o cutout flutuava sem chão — pela solução mais óbvia possível, e o gate do Paulo
  reprovou com razão ("por que o Nino tem que estar toda vez dentro de um círculo simples?").
  Duas razões para o disco morrer, e a segunda foi medida:
  1. círculo atrás de personagem lê como avatar genérico, não como cena;
  2. **o disco piorava o recorte.** O cutout gerado tem a base chapada — medi 100pt de corte
     reto no peito, idêntico em todas as colunas (#280). Contra o papel isso passa; contra um
     campo de cor sólido, geometria briga com geometria e o corte fica gritante. **Sem disco,
     a sombra de contato absorve a base reta** e o pet lê como alguém atrás de uma superfície.
     A spec antiga afirmava que o disco "esconde qualquer irregularidade de borda" — a tela
     provou o contrário: ele emoldura a irregularidade.
  Sombra e glow são **sempre quentes** (radial dos tokens), nunca `shadowColor` cinza de
  sistema, e nunca GlassView (núcleo emocional).
- **~~Painel de share em glass sobre o herói~~ → barra de ações sobre o papel (emenda do gate
  do Paulo, 2026-07-22 — ver §2c).**
- **`capture.devDone`**: some da UI (é resíduo de dev abaixo do herói).

### 2c. Emenda 2026-07-22 — o painel de ações sai de cima do cartoon (#385)

A versão anterior desta spec mandava, em dois lugares (§2 e §4), manter o painel de share
**flutuando sobre o herói**, e o justificava como *caso canônico de controle sobre mídia*. O
gate do Paulo reprovou, e a frase dele nomeia o custo que a spec não tinha contabilizado:
*"o botão de compartilhar está por cima da imagem gerada, não gostei"*.

**A regra do Liquid Glass não estava errada — estava aplicada à superfície errada.** Controle
sobre mídia é o caso canônico quando a mídia é *contexto* (uma foto de fundo, um vídeo, um
mapa). Aqui a mídia é o **produto**: o cutout é o ativo emocional do funil e a única coisa que
o tutor veio ver. Cobrir parte dele no instante do aha troca 40pt de altura por um pedaço do
próprio motivo da tela existir.

**Vigente:**

- a barra vive **abaixo do herói**, sobre o papel, e nada é desenhado sobre o cutout no estado
  `loaded` (o `NinoMascot` do peek continua fora desta regra: ele é personagem entrando na cena,
  não controle);
- **sem `FloatingSurface`** — glass sobre papel é contêiner duplo, não profundidade;
- **sem scrim `bg-night/*`** — ele existia para sobreviver a um retrato de cor arbitrária. Sobre
  o creme, duas pílulas escuras roubariam a hierarquia da ÚNICA pílula laranja da tela (§4).
  Tratamento: `secondary` (borda + branco), o mesmo dos outros botões de apoio da tela;
- a cerca de contraste do **#284** não se perde: a metade-aritmética
  (`apps/mobile/src/lib/contrast.test.ts`) continua intacta, e a metade-componente migrou para
  `PetShareCard.test.tsx` — que segue desenhando scrim sobre retrato e portanto ainda tem a
  premissa que o reveal perdeu;
- a cerca que impede a volta é **estrutural**, não de classe: `shareCorridorAnonimo.test.tsx`
  exige que `reveal-actions-panel` **não seja descendente de `reveal-hero`**.

### 2b. Tokens novos propostos (destino: `tokens.js`, mesma disciplina da #229)

| Token (PROPOSTA) | Valor | Uso |
|---|---|---|
| `paper-warm` | `#F5ECE0` | Fim do gradiente festivo do fundo (par: `background` → `paper-warm`) — reveal; reutilizável em gerando/aniversário, que no protótipo usam a mesma família |
| `peach-highlight` | `#F9CFAE` | Centro claro do **glow ambiente atrás do pet** (§2 — era o centro do radial do disco antes da emenda Aconchego v2; o disco morreu, o token migrou de superfície); é o highlight canônico dos blobs de mascote do protótipo. **Renomeado 2026-07-21**: a 1ª versão desta spec propunha `peach-glow-start`, mas o nome foi tomado pelo par linear do header do RG (`#F8C2A0`/`#F2A57B`, PR #237, já em `tokens.js`) — radial de highlight ≠ gradiente de header, dois tokens distintos |

## 3. Coreografia de entrada (timeline)

| t (ms) | O quê | Como |
|---|---|---|
| 0 | Fundo + título já presentes (sem animar layout) | — |
| 0–430 | **Pop-in do herói**: scale 0.5 → **1.08 (pico em t=250)** → 1.0 (assenta em t=430) + fade 0→1 | **A curva é o requisito; a API é escolha da implementação** — com uma trava: o pico tem que ser um **instante determinístico**, porque o haptic da linha de baixo cai nele. `withSequence(withTiming(1.08, 250, ease-out), withTiming(1, 180))` atende; `withSpring` **não** (o pico emerge da física e não é agendável) — por isso a prescrição de `withSpring damping ~14` da versão anterior desta spec **cai**. Substitui o `withTiming(420)` linear atual |
| **250** | **Haptic Success** (único da tela — já existe, #157) | `notificationAsync(Success)` **no pico do overshoot = t=250**, o mesmo instante da linha acima. Não no `onLoad` (é onde está hoje) — no `onLoad` você sente antes de ver |
| 300–2800 | **Confete** — *reavaliado, ver nota abaixo*: 7–9 partículas caindo do **topo da TELA**, rotação, stagger 100–200ms | **Contêiner = a tela**, não a caixa do herói: overlay absoluto de tela inteira (`pointerEvents="none"`), origem no topo da área visível, queda até a base — nunca escopado ao bloco do cutout. Cores SÓ dos tokens (`brand-peach`, `mint`, `sage`, `primary`); roda **UMA vez** (~2.5s) e para — celebração não é loop (o loop do protótipo é artefato de demo) |
| 300–6000 | **Sparkles** ✨ 2–3 pontos twinkle **fora de qualquer superfície quente** (hoje: o glow ambiente do herói), sobre o papel | mesmo contêiner de tela do confete. opacity/scale 2.2–3s, param após ~6s (settle) |
| 600+ | Rating + CTA aparecem | fade/slide sutil 200ms, stagger 80ms — nada compete com o herói |

**Nota sobre o confete (Aconchego v2 + pesquisa de fundamento):** a regra nova do pack é que
**confete não é padrão** — virou ruído de categoria, e 5 de 6 apps de referência celebram
abandonando o contêiner e ampliando o personagem, não jogando papel picado. **Aqui ele fica**,
e por um motivo específico: o reveal é o pico único do funil do hook, acontece **uma vez por
pet**, e a spec 11 já reserva o registro calmo (afterglow, sem confete) para o cotidiano. Se
algum dia o confete aparecer numa segunda superfície, esta exceção deixa de ser exceção e a
regra vence. **O que muda agora:** o confete deixa de ser o protagonista da celebração — o
protagonista é o pet crescendo sem moldura, com a luz vindo de baixo.

**Onde moram sparkles e confete (emenda pós-#280, reenunciada na Aconchego v2):** a regra é
**contra a superfície, não contra o objeto**. Sparkles e confete são **ambiente da TELA**:
seu contêiner é a tela inteira, e nenhum dos dois pode ser escopado à caixa do herói.

O perigo que a regra existe para evitar é de **contraste**: um ponto `peach-highlight` caindo
sobre uma superfície quente `peach-highlight` some. Medido no #280, quando essa superfície era
o disco: ΔE2000 ≈ **6.0** sobre ela contra **16.0** sobre o papel — um brilha, os outros viram
fantasma. **O disco morreu nesta mesma emenda, o perigo não morreu junto:** o glow ambiente
que o substituiu é `peach-highlight` a alpha ~0.5 e **~1.4× a altura do cutout**, ou seja, uma
superfície quente *maior* do que o disco era. Por isso a regra na letra antiga ("fora do
disco") deixaria de pegar exatamente o caso que ela foi escrita para pegar — é a lei do pack
"a lei generaliza, a enumeração não" quebrando ao vivo, num item que eu mesma enumerei.

**Enunciado vigente:** sparkles ficam **fora de qualquer superfície quente `peach-highlight`**
— hoje o glow do §2, amanhã o que ocupar o lugar dele. Se um ponto precisar cair sobre uma
dessas superfícies, ele **muda de cor** (claro sobre pêssego), não de alpha. Vale igual para
as partículas do confete que atravessarem a área do glow.

Regras de motion (herdadas dos fundamentos): anima só o que explica o que aconteceu;
Reduce Motion ativo → sem confete/sparkles, só fade 300ms; nada de loop infinito; partículas
= Views animadas simples (Reanimated), sem lib de física/Lottie — 60fps em device médio.

## 4. Hierarquia de ação (regra vigente: 1 CTA laranja/tela)

Hoje a tela acumula até 3+ pílulas `primary` (verdict selecionado, "Enviar", plan CTA).
Passa a ser:

| Ação | Tratamento |
|---|---|
| **Ver o que eu posso fazer pelo {nome}** (M20, pico→soft paywall) — *emenda 2026-07-25, §4a; era "Criar o plano do {nome}"* | ÚNICO laranja: pill full-width, gradiente `primary-gradient-start→primary`, texto grafite |
| Compartilhar · Salvar | **Emenda 2026-07-22 (§2c):** barra ABAIXO do herói, tratamento `secondary` (borda + branco, texto grafite). ~~Painel glass sobre o herói~~ — reprovado no gate: a mídia aqui é o produto, não o contexto |
| Rating (stickers do Nino) | **Emenda Aconchego v2 — descondicionada pelo Paulo:** sai o 👍/👎, entram os stickers do set (spec 10 §3): **coração** = "A cara dele!" · **pensativo** = "Não ficou". Sticker a ~48pt **sem pílula**, rótulo 12 `ink-soft` embaixo; selecionado = **spring pop (1→1.12→1) + a peça fica maior e ligeiramente elevada**, o outro cai a 40%. **Sem halo atrás** — ver nota abaixo. **Auto-submit no coração**; "não ficou" abre tags + enviar (`secondary`). Bloqueado por **#265** (assets) — até lá, 👍/👎 segue vigente |
| Refazer foto | Texto-botão `ink-soft`, sem contorno. *(Vale nos DOIS estados desta tela: o `reveal-retake` do estado de erro de imagem estava em `text-primary`, competindo com a pílula de retry, e foi alinhado no #384. Isto é sobre o `reveal-retake` do `SingleReveal`, **não** sobre o "escolher outra foto" das telas degradadas de geração, que é outro controle, em outro arquivo, e segue `text-foreground`.)* |

### 4a. Emenda 2026-07-25 — a palavra "plano" é ambígua na pior direção (#386)

O gate do Paulo, em 2026-07-22, reprovou a copy que estava na `main` (*"Ver o plano do {nome}"*)
com a frase mais dura que uma copy pode receber: *"eu que sou o dono do app não tenho certeza do
que significa quando leio"*. Esta spec pedia *"Criar o plano do {nome}"* — verbo melhor, **mesmo
substantivo**, então a emenda não é sobre o verbo.

**O diagnóstico que faltava: num app COM PAYWALL, "plano" lê como plano de ASSINATURA.** E o
destino confirma a leitura errada em vez de desfazê-la — `/plan` tem como botão seguinte
`/paywall` (`screens/Plan/index.tsx`, `router.push('/paywall')`). Ou seja: no **pico emocional
pós-reveal**, a superfície mais cara do funil, o único CTA laranja da tela parecia cobrança.

**Vigente:** o CTA nomeia o **benefício**, não o artefato, e diz o que a tela de destino de fato
mostra — as quatro coisas que o Nino faz pelo pet (vacina, dose, peso, Dr. Pet). Fica na voz do
Nino, como o `plan.intro` do destino já é, e não tem leitura de preço:

- pt: **"Ver o que eu posso fazer pelo {nome}"**
- en: **"See what I can do for {nome}"** (em inglês era pior: *plan* é literalmente o vocabulário
  de assinatura de app store)

**O que esta emenda NÃO resolve, e de quem é:** a #386 também apontava `/plan` como beco sem
saída. Isso **não** é desta issue nem da #371 — a própria #371 delegou: *"com o paywall fora do
funil, a aresta Plan → /paywall morre e o CTA passa a apontar para a tab Hoje. Tratado na issue
da aterrissagem"*. A issue da aterrissagem é a **#375**, aberta. Enquanto ela não entrar, a
ambiguidade de preço fica resolvida na COPY e a aresta para o paywall continua existindo.

**Por que a seleção não usa halo (corrigido antes de ser construído, ao ver os assets do #287):**
a primeira redação desta emenda pedia um halo radial `peach-highlight` atrás do sticker
escolhido. Só que os stickers do set têm **borda creme de recorte** (die-cut) — correta para o
destino de sticker pack, onde a borda é o que faz a peça ler sobre qualquer fundo. Halo pêssego
atrás de uma peça que já tem borda creme dá **dois halos concêntricos**, e isso lê sujo. O
realce passa a ser da própria peça: escala e elevação. *Erro meu, pego antes de virar código —
que é o único lugar barato de pegar.*

Racional do rating compacto: M23 pede rating no pico; o pico dura segundos — o caminho
feliz tem que ser 1 toque, e a tela não pode parecer um formulário. StoreReview nativo
segue disparando pós-rating (código atual, guidelines-safe).

## 5. O que NÃO entra (cercas)

- **Seletor de estilo (Pixar/Aquarela/Herói/Anime) do protótipo s4: NÃO voltar.** Canon de
  monetização (2026-07-01) substituiu estilos por **Fantasias** — estilo do Nino é fixo
  (identidade), variação é traje/sazonal e vive no funil pro/H1. Isso responde a pergunta
  aberta da #231: corte intencional. Se um dia entrar teaser de Fantasia no reveal
  (ex. camisa da Copa como isca de share), é decisão do H1, fora desta spec.
- **Sem paywall na tela**: o CTA leva ao plano (M20); o soft paywall vem depois do plano.
- **Sem glass nesta tela — zero `FloatingSurface`** *(emenda 2026-07-22, §2c + #384)*. A cerca
  antiga dizia "sem glass novo: só o painel de share existente". O #385 tirou o glass do painel
  de ações; o #384 tirou o último que restava, a caixa de recuperação do estado de erro — ali ele
  era contêiner duplo em volta de dois botões, o mesmo defeito que a spec-12 §2 matou no hub de
  Saúde. A tela inteira passou a ser papel + conteúdo.
- **Sem som** no V1 (Duolingo usa som+haptic; nós ficamos só no haptic até termos direção
  de áudio) — decisão desta spec, reversível.

## 6. Estados

| Estado | Tratamento |
|---|---|
| Imagem carregando (URL ok, bytes vindo) | **Shimmer no lugar do cutout** (mesma linguagem do skeleton da geração), com a sombra de contato e o glow presentes — o shimmer é o alguém em cena, então o suporte fica *(era "disco + shimmer" antes da emenda Aconchego v2; o disco morreu, a exceção do loading sobrevive na superfície que o substituiu)*. Confete NÃO dispara até a imagem pintar (`onLoad`) — a festa espera o aniversariante |
| Imagem falhou | Copy gentil pet-cêntrica ("Não consegui mostrar o cartoon agora — tenta de novo?") + retry. **Some tudo que serve ao cartoon** — a regra é essa, não a lista. Ficam a copy, o retry e a saída ("Refazer foto") — **nunca** moldura vazia com botões órfãos (achado Lupa) |
| Rating enviado | Linha de agradecimento (atual) — sem remover o CTA de plano |
| Reduce Motion / Reduce Transparency | Sem partículas. *(Emenda 2026-07-22, §2c + #384: a segunda metade desta linha — "glass do share vira superfície sólida" — **caiu junto com o glass**. Não há mais `FloatingSurface` nenhum nesta tela, nem no estado feliz nem no de erro, então o Reduce Transparency não tem o que degradar aqui: tudo já é opaco por construção.)* |

**O que "serve ao cartoon" (lista de exemplo, NÃO de definição):** o glow ambiente, a sombra
de contato, o bloco de rating, o CTA de plano, o painel de share e **o título/subtítulo** —
que anunciam o cartoon e por isso servem a ele. A lista existe para ser conferível; quem manda
é a regra. *Aprendi isso do jeito caro **duas vezes**: (1) a primeira versão desta emenda
enumerou três itens e esqueceu o título, e a tela passou a exibir "Tcharam! ✨" por cima de
"Não consegui mostrar o cartoon agora" — fanfarra sobre falha, mentira emocional e o oposto do
ADR 0007; (2) a lista seguinte começava com "o disco", e a emenda Aconchego v2 matou o disco —
item enumerado que deixa de existir leva junto a cobertura que ele carregava. **A lei
generaliza, a enumeração não**, e é por isso que a regra vem antes da lista nos dois casos.*

**Por que o suporte some no erro (emenda pós-#280, com shot; reenunciada na Aconchego v2):**
palco existe para dar chão a alguém. No #280 o suporte era o disco, e sem cutout ele virava um
círculo pêssego sólido de 260pt ocupando o terço superior da tela com uma mensagem de erro
embaixo — a própria "moldura vazia" desta linha, numa forma mais literal que a original. Hoje
o suporte é outro (**glow ambiente + sombra de contato**) e a regra é a mesma, porque ela
nunca foi sobre o disco: **elemento de suporte some com o suportado** (pack §1). Sem cutout,
não se desenha nem glow nem sombra — sombra de contato sem contato é uma mancha elíptica no
meio do nada. O *loading* segue como exceção documentada: ali o shimmer ocupa o lugar do
cutout, então há alguém em cena.

**Sobre "MANTER como está" (§2, painel de share) — a frase morreu, a lição não.** A frase
original mandava preservar o **material** do painel (glass `regular` + scrim) e foi **revogada
pela emenda 2026-07-22 (§2c)**, que tirou o painel de cima do herói. O que fica é o que ela
ensinou: *preservação não é blindagem.* Um item marcado "manter" não se isenta das regras que
entraram DEPOIS desta spec — foi assim que `reveal.share` atravessou o redesenho com emoji 📤 ao
lado de um `SFSymbol`, violando "ícone OU emoji, nunca ambos" (pack §1). E o §2c é a mesma lição
uma volta acima: nem o material sobreviveu, porque a justificativa dele ("controle sobre mídia")
valia para mídia-contexto, não para mídia-produto.

## 7. Critérios de aceite (mapeiam a #231)

- [ ] Geração real validada renderizando (Pré-condição §0).
- [ ] **Pop-in com overshoot: pico de scale 1.08 em t=250ms**, assentando em 1.0 até t=430ms
      (§3) + confete once-through + sparkles com settle, cores só dos tokens. *A técnica é
      livre desde que o pico seja um instante determinístico — `withSpring` não serve, e a
      prescrição antiga de `damping ~14` está revogada (§3).*
- [ ] **Haptic Success no PICO do overshoot = t=250ms** (§3), o mesmo instante da linha
      acima — não no `onLoad`, onde está hoje: lá você sente antes de ver. *Trava: o disparo
      é agendado no fim da primeira perna da animação (callback ou `withDelay(250)`), não
      acoplado ao carregamento da imagem.*
- [ ] **Confete e sparkles são ambiente da TELA, não do herói** (§3): o contêiner é um overlay
      absoluto de tela inteira com `pointerEvents="none"`; nenhum dos dois é filho da caixa do
      cutout. *Trava: no #280 a rajada vivia dentro do `View` de `DISC_SIZE` — com o disco
      deletado, esse contêiner deixa de existir, e "cai do topo" precisa dizer topo de quê.*
- [ ] **Nenhum sparkle sobre superfície quente `peach-highlight`** (§3): os pontos ficam fora
      da área do glow ambiente. Verificação no shot: cada sparkle mede ΔE2000 ≥ 12 contra a
      superfície imediatamente atrás dele. *Se um precisar cair ali, muda de cor — nunca de
      alpha.*
- [ ] **Sem moldura atrás do pet** (emenda Aconchego v2): nenhum disco, círculo ou forma
      sólida — o cutout é assentado por **sombra de contato elíptica** (~150×26pt, radial
      quente, alpha ~0.35) sob as patas, mais glow ambiente. Verificação no shot: traçar o
      contorno do pet e não encontrar nenhuma borda geométrica fechada atrás dele.
- [ ] **A base reta do recorte não é perceptível** — com a sombra no lugar, o corte chapado do
      peito deixa de ler como corte. Verificação: no shot, a transição do peito para o fundo
      não forma uma linha horizontal contínua de mais de ~40pt.
- [ ] **Fundo é gradiente quente de tela inteira**, com luz de canto: amostrar topo e base do
      shot dá `background` e `paper-warm` respectivamente, **e** o canto inferior-direito é
      mensuravelmente mais quente que o inferior-esquerdo (ΔE2000 ≥ 2 entre os dois cantos).
      Sem degrau: nenhuma transição >2.5 ΔE2000 em varredura horizontal.
- [ ] **Rating com stickers do Nino** (§4 + spec 10 §3): coração/pensativo a ~48pt, **sem
      pílula**, rótulo 12 embaixo; selecionado por **escala + elevação (spring pop 1→1.12→1),
      SEM halo atrás** (§4 — halo pêssego sob peça com borda die-cut dá dois halos
      concêntricos), e o outro a 40%. Zero 👍/👎 na tela. *(Depende da #265 — enquanto os assets não estiverem no bundle, este critério fica
      explicitamente PENDENTE e o 👍/👎 vigente não é desvio.)*
- [ ] Glow colorido atrás do cutout; **nada de hex cru no componente**.
- [ ] **Os dois tokens novos aparecem na tela, não só em `tokens.js`** (emenda pós-#280):
      `peach-highlight` é o centro do radial do **glow ambiente atrás do pet** (§2 — não mais
      do disco, que a emenda Aconchego v2 matou) **e** `paper-warm` é o fim do
      gradiente do fundo (`background` → `paper-warm`). Token declarado e não usado é
      critério não atendido — a declaração nunca foi o pedido.
- [ ] **A tela tem voz própria** (§2): título "Tcharam! ✨" e subtítulo "Esse é o {nome} em
      cartoon" — o reveal não pode se apresentar com o header "Captura" herdado da tela
      anterior. É o momento uau: ele se anuncia.
- [ ] **"Refazer foto"** presente como texto-botão `ink-soft` sem contorno (§2/§4).
- [ ] **CTA do plano é pill FULL-WIDTH com gradiente** `primary-gradient-start`→`primary`
      (§4) — não uma pílula hug chapada.
- [ ] **Estado de erro não pede ação sobre o que não se pode ver** (§6): com a imagem falhada
      **não renderiza nada que sirva ao cartoon** — a regra é essa, e hoje ela alcança glow
      ambiente, sombra de contato, bloco de rating, título/subtítulo e painel de share. Ficam
      a copy gentil, o retry e a saída. *(Duas redações anteriores falharam por enumerar: a
      primeira dizia "painel de ações órfão" e foi lida como o `FloatingSurface`; a segunda
      abria a lista com "o disco", que esta emenda deletou.)*
- [ ] **TRAVA DE TESTE do estado de erro** — o teste do estado de falha assere **ausência por
      `testID`, não por nome**: `queryByTestId('rating-block')` nulo, além do
      `reveal-actions-panel` que já é verificado. *Achado do **Sherlock** ao reauditar o
      próprio ✅ que deu no #280: o teste se chama "sem moldura vazia com botões órfãos" e
      afirma só o painel — nome de teste não é asserção, e o mesmo verde convivia com a tela
      perguntando "Ficou a cara dele?" sobre uma imagem que não carregou. Sem esta linha, o
      critério acima passa e o defeito volta.*
- [ ] **Um botão, um sinal**: `reveal.share` sem emoji — o `SFSymbol` de compartilhar já é o
      ícone (regra ícone-OU-emoji, pack §1). *(A cerca "MANTER como está" do §2, que cobria o
      material do painel, foi revogada pela emenda §2c — este critério, que era sobre o
      CONTEÚDO do botão, segue valendo intacto.)*
- [ ] **Copy do rating é a do §2** — "Ficou a cara dele?", não a genérica "Esse cartoon
      parece o seu pet?": o vínculo é com o pet pelo nome, não com o artefato.
- [ ] Hierarquia: 1 pílula laranja na tela (plan CTA); rating é a linha compacta do §4 com
      **auto-submit na resposta positiva** (coração; 👍 enquanto a #265 não fechar);
      `capture.devDone` removido.
- [ ] Reduce Motion respeitado; haptic único de Success mantido.
- [ ] Screenshot (estado feliz + estado de falha) para o gate do Paulo antes do merge.

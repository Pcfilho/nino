# `NinoGuide` — o mascote-anfitrião com fala

**Primeira colheita do DS** (lei do pack §1, *design system por colheita*). Canonizado por ordem
direta do Paulo, sem esperar a segunda aparição formal: ele aprovou o padrão de olho no simulador
(*"estilo pet com balão"*) no rework do #280.

| | |
|---|---|
| implementação | `apps/mobile/src/components/ui/NinoGuide.tsx` (existe; 153 linhas, **byte-idêntica** nos **quatro** branches que a consomem — `feat/231-reveal`, `feat/291-confirmacao-foto`, `feat/293-erros-geracao-acionaveis`, `feat/230-onboarding-captura-blobs`. Blob OID **`cbfb74d1c01c`**, reproduzível com `git rev-parse <ref>:apps/mobile/src/components/ui/NinoGuide.tsx`) |
| consumidores hoje | reveal/erro (#280) · confirmação de foto (#294) · erro de geração (#293) · **carteira de vacinação (#266)** |
| doutrina de origem | `addendum-mascote-guia.md` §1 (a lei do anfitrião), §2.3 (âncora), §2.3b (faixas de tamanho), §4 (erro em duas classes) |
| referência de acabamento | Finch — mascote com balão de fala na home (`.context/mobbin/finch/home-balao-fala-big-hug.webp`) · para o `stage`: [Duolingo — unit failed](https://mobbin.com/screens/0ee296cd-79ad-4c5c-b188-667df8c0b605) (`docs/research/mascot-refs/2026-07-21-mobbin/duolingo-unit-failed-sad-owl-slumped.webp`) |

> **Esta spec é a casa do contrato.** As tabelas normativas do `addendum-mascote-guia.md` §2/§2.1/
> §2.2 passam a ser **histórico**; onde divergirem, vale esta. A poda daquele §2 (virar ponteiro
> para cá) sai em emenda **logo após o merge do #302**, que está com a mão naquele mesmo
> parágrafo — mexer nele agora produziria conflito e um diff sujo. *Dívida declarada porque duas
> casas são duas verdades, e é o defeito que já me custou um ciclo.*

---

## 1. Quando usar — e quando não

**A fronteira do componente é o balão.** Tem fala → `NinoGuide`. Não tem → `NinoMascot` direto.

**USE quando a tela pede, explica, espera ou lamenta** (lei do anfitrião): confirmação de foto,
erro de geração, contratempo do reveal, empty state que precisa convidar, tela de espera longa,
pedido de permissão.

**NÃO use:**

| situação | o que usar | por quê |
|---|---|---|
| celebração/hero **sem fala** (all-done da spec 11) | `NinoMascot` 176-234pt | sem fala não é guia, é mascote — a terceira faixa fica fora do componente de propósito |
| avatar de identidade (header do Dr. Pet, card do pet) | `NinoMascot` 48-56pt | o mascote ali **é quem fala em outro lugar**, não quem endereça a tela |
| micro-erro **reversível** (campo inválido, toque que desfaz) | banner colorido, sem rosto | adendo §4: gato triste sobre campo inválido dramatiza falha pequena, e desproporção fere o ADR 0007 pelo mesmo motivo que punição fere |
| paywall, planos, preço | nada de mascote | o Nino é vínculo, não vendedor (adendo §11) |
| **duas vezes na mesma tela** | um só | o anfitrião é da **tela**; dois anfitriões é ruído, não presença |
| dentro de lista/scroll repetido | nada | fala que se repete a cada item vira legenda, não voz |

> **Emenda 2026-07-27 — o welcome sai da linha do hero (decisão do Paulo, de olho no simulador).**
> A tabela acima abria exceção nominal para o welcome; ela acabou. A tela **pede uma foto** e a
> copy já é primeira pessoa do Nino (*"Oi, eu sou o Nino… Me mostra uma foto do seu pet e eu
> desenho ele pra você"*) — pela lei do anfitrião isso é **fala**, e fala mora no balão. O welcome
> passa a `NinoGuide variant="stage"` (mascote 160pt). O **all-done da spec 11 continua** na linha
> do hero: aquele caso é genuinamente sem fala (ver #581). *A régua que sobra é a de sempre: esse
> texto é o Nino falando, ou é a tela falando?*

---

## 2. Anatomia

### 2.0 API

```tsx
export interface NinoGuideProps {
  /** Fala do Nino. Sempre via t(). Cerca de copy: ≤90 caracteres (copy-voice-pt-br.md §3). */
  message: string;
  /** Pose. Aceita NinoPose = NinoExpression ∪ NinoReaction. @default 'resting' */
  expression?: NinoPose;
  /** @default 'inline' */
  variant?: 'inline' | 'stage';
  /** Lado do mascote na variante inline. @default 'left' */
  side?: 'left' | 'right';
  /** Ciclo de espera (§2.5). Quando presente, pose e fala alternam. */
  steps?: Array<{ pose: NinoReaction; message: string }>;
  /** Passo atual, se a tela controla (ex.: estágio real do job). Sem isto, cicla por tempo. */
  stepIndex?: number;
  testID?: string;
}
```

> **Cerca de espelhamento** (nasceu ao aprovar os assets da #297). A peça `guiando` tem a **pata
> estendida para a direita**. Com `side="left"` (o default) ela aponta **para o balão** e o gesto
> reforça a fala, de graça. Com **`side="right"` o componente TEM que espelhar a imagem
> (`transform: [{ scaleX: -1 }]`)**, senão o Nino aponta para fora da tela. Vale para qualquer
> pose com gesto lateral; hoje, só `guiando`. **Hoje isso não está implementado** — ver a deriva
> D3 no §4, que é dupla: nem o mascote espelha nem o rabicho troca de lado.

*Nota de contrato: a prop chama-se `expression` mas aceita `NinoPose`. Ver o rider do §4 — o nome
é a última porta por onde as duas famílias (estado de evolução × reaction de UI) se confundem.*

### 2.1 `inline` — o Nino ao lado do conteúdo

Quando a tela **já tem protagonista** (foto, formulário, lista). O Nino comenta.

```
[ mascote 88pt ] ←12pt→ [ balão flex-1 ]
```

| propriedade | valor |
|---|---|
| mascote | **88pt** quadrado, `contentFit: contain` |
| gap mascote↔balão | **12pt** |
| balão: fundo | `card` (`#FFFFFF`) |
| balão: borda | **1pt `border`** (`#E8E0D6`) — **estrutural, não decorativa** (§3.1) |
| balão: raio | **18pt** + `borderCurve: 'continuous'` |
| balão: padding | **12pt** vertical · **14pt** horizontal |
| balão: texto | **15/21**, `foreground`, alinhado à esquerda |
| rabicho | 10×10pt na lateral voltada ao mascote, **vértice a 24pt do topo do balão** (aponta para a cabeça, não para o corpo) |
| alinhamento vertical | topo do balão = topo do mascote **+6pt** |
| largura do balão | `flex-1` — **245pt** numa tela de 393pt com `px-6`; **227pt** em 375pt (é a variante mais estreita das duas, e é ela que decide o limite de copy) |

### 2.2 `stage` — o Nino **é** o conteúdo

Quando **não há outro protagonista**: contratempo, empty state, espera.

```
        [ mascote 160pt ]
        [ sombra de contato ]
     [ balão, máx 260pt, centrado ]
```

| propriedade | valor |
|---|---|
| mascote | **160pt** |
| sombra de contato | elipse radial quente `brand-peach` → transparente, **alpha 0.30 no centro**, centrada no eixo do mascote. **Nunca `shadowColor` cinza.** Ler §3.2 antes de mexer no tamanho |
| gap sombra↔balão | **10pt** |
| balão | **máx 260pt**, centrado; mesmos fundo/borda/raio/padding do `inline` |
| balão: texto | **15/21**, `foreground`, **centrado** |
| rabicho | 10×10pt no **topo** do balão, centrado, apontando para o mascote |
| superfície de trás | o **papel da tela** (`background`); não aninhar dentro de `muted`/card. **Recomendação, não cobrança — é a decisão N1 do §5, aguardando o gate do Paulo** |

### 2.3 Motion

- Entrada: **fade + rise 8pt, 250ms**, com o **mascote chegando primeiro e o balão 80ms depois**.
  *O anfitrião entra, depois fala* — a ordem é o requisito; o stagger é como se obtém.
- `stage`: flutuação contínua **±4pt, ciclo de 4.8s**. `inline`: sem flutuação.
- **Amplitude é proporcional ao tamanho, não constante — ~2.5-4.5% da altura do mascote**
  (160pt → 4pt · 180-190pt → 8pt). *Emenda 2026-07-22, e é o primeiro caso de deriva que o DS
  pegou depois de existir:* eu havia escrito que o `stage` flutua com **"a mesma assinatura do
  welcome"**, e no mesmo dia o `NinoMascot` ganhou `floatY` com `FLOAT_DISTANCE = 8` (#266)
  enquanto o `NinoGuide` flutua a 4. **Duas assinaturas para o mesmo gesto, nenhuma errada
  sozinha** — porque não havia regra, havia duas decisões separadas tomadas em semanas diferentes.
  A regra proporcional é a única que sobrevive ao terceiro tamanho, que é exatamente o momento em
  que a divergência sairia cara.
- **Reduce Motion:** sem flutuação, sem rise; só o fade de 250ms.

### 2.4 A11y

- O **balão carrega o texto acessível** (`accessibilityLabel` = a fala).
- O mascote é `accessibilityElementsHidden` + `importantForAccessibility="no-hide-descendants"`:
  a fala já diz quem está falando; anunciar "Nino" antes de cada frase é ruído no VoiceOver.
- `testID`: `nino-guide` (raiz) · `nino-guide-mascot` · `nino-guide-bubble`.

---

### 2.5 Ciclo de espera — quando o Nino tem mais de uma coisa a dizer

*Migrado da spec 13 (#317) ao mergear o #312: capacidade do componente tem uma casa só. A spec 13
fica com a aplicação de tela.*

Ativado por `steps`. **Não é uma terceira variante:** `variant` governa **composição**
(`inline` × `stage`); ciclar é **comportamento**. Se comportamento virasse variante, a combinação
seguinte pediria `stage-ciclo-right` e o componente entra em explosão combinatória.

| propriedade | valor | por quê |
|---|---|---|
| duração de cada passo | **2400ms** | mesmo compasso da flutuação; passo mais curto lê como *glitch* |
| transição | **crossfade 400ms**, pose e balão **juntos** | separados, o Nino troca de cara antes de trocar de assunto |
| ordem | a do array, **sem embaralhar** | ordem aleatória destrói a leitura de progresso |
| fim do array | **volta ao início, sem acelerar e sem escalar** | a espera não fica ansiosa |

**As duas cercas contra dramatizar espera curta** — sem elas, um job que volta rápido produz um
teatro de 200ms, que é pior que não ter teatro nenhum:

1. **Atraso de entrada: 400ms.** Antes disso o ciclo não aparece.
2. **Piso de permanência: 1200ms.** Uma vez visível, permanece pelo menos isso. Sem o piso, o
   atraso **empurra o pisca-pisca para frente em vez de matá-lo**.

E a cerca que limita as duas: **o resultado nunca espera a animação.** Passado o piso, o conteúdo
real entra assim que existir — um passo pode ser cortado pelo sucesso (é o prêmio chegando); o
que **nunca** pode é um passo ser cortado por **outro passo**.

**Reduce Motion mantém o crossfade.** A troca de pose e fala é **conteúdo** — muitas vezes a única
evidência de que o app está trabalhando. O que cai é flutuação e *rise*, nunca a informação.

**A11y do ciclo:** a cada troca, anunciar a nova fala em região *polite* — para quem não vê, o
ciclo é a única evidência de progresso.

---

## 3. As réguas que o componente cumpre **por construção**

Esta seção é o argumento de "consome, não reimplementa": consumir faz a tela passar de graça em
régua que, inline, ela teria de reconquistar — e falhar em silêncio.

### 3.1 O balão é definido pela BORDA, não pelo fill

Medido (ΔE2000 entre tokens):

| | sobre `background` | sobre `muted` |
|---|---|---|
| fill `card` contra a superfície | **3.15** (contraste 1.07:1) | 5.56 |
| hairline `border` contra a superfície | **5.42** | **2.89** |

Sobre o papel da tela, o branco do balão contra o creme do fundo dá **ΔE 3.15** — em cima do
limiar de percepção. **Quem faz o balão existir é a hairline.** Removê-la "porque card branco não
precisa de borda" apaga o balão; é o tipo de simplificação que parece limpeza e é deleção.

### 3.2 A sombra de contato: o número publicado é a armadilha

| | valor |
|---|---|
| corpo do gato a 160pt (bbox de alfa 429px sobre canvas 1024) | **67.0pt** |
| caixa do gradiente (`w-24`) | 96.0pt = **1.43× o corpo** |
| **sombra perceptível** (alpha ≥ 0.10, abaixo disso ΔE < 3 contra o papel) | **64.0pt = 0.95× o corpo** |

O 96pt é a **caixa do gradiente**, não a sombra. A sombra que o olho vê tem a largura do gato —
que é o que faz ela ler como **contato** e não como holofote. Quem reimplementar lendo
"elipse 96×16" com fill chapado ou blur produz uma poça 1.43× maior que o bicho.

> **Critério (perceptual, conferido no shot):** a sombra visível tem a largura do corpo do mascote
> (±10%) e desaparece antes da borda da caixa. Alpha central de referência: **0.30** sobre papel.

### 3.3 Âncora — satisfeita por construção, com folga medida

A régua (adendo §2.3): base do mascote **±4pt** do apoio **e** centroide do apoio no eixo do
mascote **±8pt**. No `stage`, com o contorno de alfa medido nas três reactions:

| pose | patas acima da base da caixa | centro da sombra | Δ base (lim 4) | Δ eixo (lim 8) |
|---|---|---|---|---|
| `desculpas` | 10.94pt | 12pt | **1.06** ✅ | **1.20** ✅ |
| `duvida` | 10.78pt | 12pt | **1.22** ✅ | **1.84** ✅ |
| `guiando` | 10.78pt | 12pt | **1.22** ✅ | **0.48** ✅ |

Isso só vale porque os três assets compartilham linha de base (69-70px) e centroide-x (500-515)
— os invariantes do #302. **Asset novo fora daqueles invariantes quebra a âncora de todas as telas
de uma vez**, e é por isso que a régua de asset e a de composição são a mesma régua.

No `inline` **não há apoio**: o mascote não flutua porque o balão o ancora lateralmente. A régua
de âncora não se aplica — e essa é a razão de o `inline` não ter sombra.

### 3.4 Densidade

O `NinoGuide` não garante a régua de densidade (D1 ≥25% · D2 ≤12% · D3 ≤18% · D4 ≤12%): ela é da
**tela**. Mas o `stage` é a peça que costuma resolvê-la — foi ele que tirou o erro do reveal de
**4.2% de ocupação** para dentro dos limites. Medir com `docs/design/tools/density-check.py`.

---

## 4. Deriva medida — componente construído × contrato escrito

Auditoria feita **antes** de canonizar qualquer um dos dois (cerca 3 da lei). Onde o construído
passou pelo olho do Paulo e o doc não, **o doc cede**.

| # | contrato escrito (adendo §2) | construído | veredito |
|---|---|---|---|
| D1 | balão `stage` máx **300pt** | **260pt** | **doc cede.** 260 foi o que passou no gate; 300 nunca foi visto. Canonizado: **260pt** |
| D2 | balão "máx **3 linhas**" | sem `numberOfLines` | **doc cede, com emenda.** Truncar a fala do Nino com reticências é pior que um balão de 4 linhas. O teto de 3 linhas vira **cerca de copy** (≤90 caracteres, `copy-voice-pt-br.md`) verificada **no shot**, não prop do componente |
| D3 | `side="right"` **tem que** espelhar (`scaleX: -1`) | **não espelha** | **defeito**, e são **dois**: o mascote não espelha *e* o rabicho continua na esquerda do balão, apontando para o vazio. Nenhuma tela usa `side="right"` hoje — é uma armadilha carregada, não um bug ativo |
| D4 | prop tipada `NinoExpression` | tipada `NinoPose` | **doc atrasado, código certo** — o `NinoPose = NinoExpression ∪ NinoReaction` do #303 é posterior ao adendo. Corrigido aqui |

**Rider do D4 (proposta, não bloqueia):** a prop ainda se chama `expression` e aceita `NinoPose`.
Uma tela escreve `expression="desculpas"` e o código passa a ler *"o estado do Nino é
desculpas"* — que é exatamente o que o ADR 0007 proíbe como estado de evolução, e a confusão de
famílias que o #303 acabou de separar no contrato. **Renomear para `pose`** (`NinoGuide` +
`NinoMascot` + 3 call sites) fecha a última porta onde as duas famílias se misturam. Zero pixel
muda. Sugestão de issue `area:contracts`.

---

## 5. Decisões novas — tomadas ao escrever, **ainda devem gate**

Marcadas separadas porque canonizar não é aprovar (cerca 1 da lei).

- **N1 — o `stage` se apoia no papel da tela, não dentro de outra superfície.** Hoje o erro de
  geração (#293) monta o `stage` dentro de um bloco `bg-muted rounded-card`. Dois motivos: (a)
  medido, a hairline do balão cai de **5.42 para 2.89** sobre `muted` — abaixo do limiar, o balão
  perde a definição e vira bloco branco solto; (b) composição, o `stage` **é** o palco, e
  aninhá-lo num cartão de cantos arredondados devolve o personagem para dentro de uma moldura
  concêntrica — a figurinha em bolha que a Aconchego v2 inteira existe para matar (pack §1, lei 8).
- **N2 — 88 / 160 / 176-234 são as três faixas, e tamanho fora delas é sintoma.** *(Emenda
  2026-07-27: as três faixas continuam; o que mudou é quem ocupa a terceira. O welcome saiu dela
  por decisão do Paulo — ver a emenda do §1 — e desceu para os 160pt do `stage`. A faixa de hero
  fica com o all-done da spec 11.)* Hoje há
  mascote a 96pt (Plan, PermissionWarmUpSheet) e 112pt (DailyDigest), todos no vão entre a faixa
  de decisão e a de beat. Não é erro de pixel: é sinal de tela que não decidiu se o Nino
  **conduz** ou **ilustra**.

---

## 6. Censo de adoção — quem já deveria consumir e não consome

Regra que nasce com violação não declarada nasce sem dentes. Varredura dos 9 importadores de
`NinoMascot` (fora testes):

| ocorrência | forma atual | veredito |
|---|---|---|
| `screens/Plan/index.tsx` (96pt) | mascote + título + parágrafo centrados | **candidato a `stage`** — a tela **explica** o plano; o texto já é fala do Nino, só não está no balão |
| `components/ui/PermissionWarmUpSheet.tsx` (96pt) | mascote + título + corpo centrados | **candidato a `stage`** — a tela **pede** permissão. É o caso mais puro da lei do anfitrião |
| `screens/DailyDigest/index.tsx` (112pt) | mascote + título + subtítulo centrados | **candidato**, a confirmar contra a spec 11 (se for palco de celebração, é `NinoMascot` sem fala) |
| `screens/DrPetChat/index.tsx` (48pt) | avatar no header, ao lado do nome | **legítimo** — identidade, não anfitrião |
| `NinoBondCard` · `PetIdentityCard` | vínculo / avatar | **legítimos** |
| `screens/Onboarding/…/OnboardingSteps` (welcome, 176pt) | mascote + título + parágrafo centrados | **migrado para `stage`** (2026-07-27, decisão do Paulo — emenda do §1). Era lido como hero legítimo por não ter balão; era o mascote-selo com a fala solta embaixo, o mesmo padrão das três linhas acima |

**O padrão que o censo revelou e a taxonomia não tinha:** *mascote + parágrafo centrado, sem
balão* — hoje a forma **mais comum** do mascote no app (3 ocorrências) e que não é nem guia nem
hero. É a forma híbrida que produz o diagnóstico do Paulo: o mascote vira **selo**, não anfitrião.
**A pergunta que decide cada caso é uma só: esse texto é o Nino falando, ou é a tela falando?**
Se é o Nino, vai para o balão. Se é a tela, o mascote não deveria estar ali.

*Encaminhamento: não são fixes desta spec. Viram issues do Maestro, uma por tela, cada uma com o
seu gate.*

---

## 7. Critérios de aceite (observáveis)

Do **componente**, verificáveis no shot ou no diff:

1. Nenhuma tela monta mascote + texto à mão: quem tem fala importa `NinoGuide` de
   `@/components/ui`. **Cerca mecânica de review:** importador novo de `NinoMascot` fora da lista
   legítima do §6 é **CHANGES** até justificar.
2. `inline`: mascote 88pt · gap 12pt · topo do balão 6pt abaixo do topo do mascote · rabicho
   apontando para a **cabeça**.
3. `stage`: mascote 160pt · balão centrado, máx 260pt · rabicho no topo. **A superfície de trás
   (papel da tela, §5 N1) só é cobrável depois do gate do Paulo** — é decisão nova, não canon;
   até lá, é recomendação e o review não reprova por ela.
4. A hairline do balão é visível em ambas as variantes (§3.1) — balão sem borda reprova.
5. A sombra visível tem a largura do corpo do mascote ±10% e some antes da borda da caixa (§3.2).
6. Base do mascote a ±4pt do centro da sombra; centroide da sombra a ±8pt do eixo do mascote.
7. O balão não passa de **3 linhas** em nenhuma das duas variantes, na tela mais estreita
   suportada (375pt) — cerca de **copy**, não de truncamento.
8. `side="right"`: mascote espelhado (`scaleX: -1`) **e** rabicho na lateral direita do balão.
   Enquanto os dois não existirem, `side="right"` não é usado por tela nenhuma.
9. Reduce Motion: sem flutuação e sem rise; só fade.
10. Um `NinoGuide` por tela.

**Segunda pergunta do review** (lei 7 do pack): *aguenta ficar ao lado do balão de fala do Finch
e do unit-failed do Duolingo?*

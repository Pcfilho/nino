# Padrões de tela e de componente — o esqueleto que faltava

> Contrato de composição. Irmão de `navegacao.md` (que decide **onde** a tela mora) e de
> `direction-aconchego-v2.md` (que decide **como** ela é iluminada). Este decide **do que ela é
> feita**.
>
> **Escopo:** `apps/mobile`. Não reabre lei nenhuma — `navegacao.md` §2 (os 4 baldes), a escala
> 28/22/17/15/12, `tokens.js` como fonte única de cor, `copy-voice-pt-br.md` e a ADR 0007
> continuam valendo palavra por palavra. O que ele faz é **dar porta** a elas.

---

## 1. Por que este doc existe

`hierarquia-de-botoes.md` §1 já enunciou o diagnóstico e ele vale para o layout inteiro:

> *lei sem porta vaza pela parede.*

Medi o mesmo defeito uma camada acima. **Não há shell de tela.** O que existe é `FormScreen` —
um shell de **formulário** — e cinco telas de lista o usam assim mesmo, cada uma carregando o
**mesmo comentário copiado** pedindo desculpa por isso:

```
"Lista sem rodapé continua no FormScreen de propósito…"
   → DietPlan · MedicalHistory · MedicationCalendar · WeightCurve · PetProfile
```

Comentário repetido cinco vezes não é explicação, é **sintoma**. As outras 12 telas montam
`SafeAreaView` + `ScrollView` à mão, e o resultado é medível:

| eixo | quantas versões coexistem | evidência |
|---|---|---|
| bordas de safe-area | **6** | `[l,r,b]` · `[l,r]` · as quatro · nenhuma · default · `SafeAreaView` do `react-native` |
| padding horizontal | **3** | `px-4` (20 usos) · `px-6` (18) · `px-5` (3) |
| ritmo vertical | **5** | `py-6` · `pb-10 pt-2` · `pb-4 pt-2` · `pb-8 pt-4` · `p-5` |
| gap | **4** | `gap-2` (35) · `gap-3` (25) · `gap-4` (13) · `gap-5` (6) |
| grafia de "isto é um título" | **5** | `text-lg font-semibold` (11) · `text-xl font-bold` (4) · `text-center text-2xl font-bold text-foreground` (3) · `text-lg font-bold text-foreground` (2) · `text-xl font-semibold` (1) |
| `<TextInput>` cru com a MESMA className | **14 arquivos** | `rounded-card border border-border bg-card px-4 py-4` |

A última linha é a mais reveladora: existe uma **cerca de lint**
(`check-textinput-placeholder-color.js`) que só precisa existir porque o **componente** não
existe. Quando a casa põe uma cerca no lugar de uma porta, a porta é o conserto.

**O mesmo raciocínio da colheita, aplicado aqui.** A lei do DS por colheita diz que componente
nasce de padrão aprovado 2×. Nada abaixo é invenção: cada primitivo deste doc é um padrão que já
está no app entre **5 e 20 vezes**, escrito à mão, cada vez um pouco diferente. *Colher não é
criar — é parar de reescrever.*

---

## 2. A régua de espaço — três gaps, um padding

Antes dos componentes, os números. Sem eles, cada primitivo reabre a discussão.

| medida | valor | onde |
|---|---|---|
| padding horizontal de tela | **`px-6`** (24) | toda tela, sem exceção |
| ritmo vertical de tela | **`py-6`** (24) conteúdo · **`py-4`** (16) lista | pelo `variant` do `Screen` |
| gap entre **blocos** de uma tela | **`gap-5`** (20) | seções, campos de formulário |
| gap entre **itens** de uma lista | **`gap-3`** (12) | linhas, cards irmãos |
| gap **dentro** de um componente | **`gap-2`** (8) | ícone+label, título+subtítulo |

> **`gap-4` sai.** Não porque 16 seja feio, mas porque quatro degraus vizinhos (8·12·16·20) não
> são uma escala — são a ausência de uma. Três degraus se decoram; quatro se consultam, e ninguém
> consulta. As 13 ocorrências migram para `gap-3` ou `gap-5` conforme o papel.

**Raio e sombra não mudam:** `rounded-card` (22) e `rounded-full` continuam sendo os dois raios,
com `borderCurve: 'continuous'`; sombra continua sendo **elipse de contato quente em SVG**, nunca
`shadowRadius` cinza (`direction-aconchego-v2.md` §3.4 — matéria no conteúdo, chrome nativo).

---

## 3. `Screen` — o shell, em cinco variantes

Uma porta, cinco comportamentos. **O `variant` é escolhido pelo que a tela FAZ**, não pelo que ela
parece.

```ts
type ScreenVariant = 'scroll' | 'list' | 'form' | 'plain' | 'stage';

interface ScreenProps {
  testID?: string;
  children: ReactNode;
  variant?: ScreenVariant;      // default: 'scroll'
  /** Só em 'form': ação fixa no rodapé, nunca rola com o conteúdo. */
  footer?: ReactNode;
  scrollTestID?: string;
  /** Escape hatch declarado. Se você precisou disto, diga na PR por quê. */
  edges?: readonly Edge[];
  /** Classes extras no container de conteúdo. */
  className?: string;
}
```

| variant | o que monta | para que tela |
|---|---|---|
| `scroll` | SafeArea `[l,r,b]` + ScrollView · `gap-5 px-6 py-6` · `contentInsetAdjustmentBehavior="automatic"` | conteúdo sob header nativo (perfil, evolução, export) |
| `list` | idem, mas `gap-3 px-6 py-4` e sem `KeyboardAvoidingView` | listas de registro (vacinas, doses, pesos, histórico) |
| `form` | `scroll` + `KeyboardAvoidingView` + `keyboardShouldPersistTaps="handled"` + rodapé fixo | os 6 formulários do #404 |
| `plain` | só SafeArea `[l,r,b]` — a tela gerencia a própria rolagem | chat, câmera, qualquer tela com scroll invertido |
| `stage` | full-bleed, **gradiente quente de tela inteira** (`background` → `paper-warm`), SafeArea nas quatro bordas | funil e palcos emocionais (welcome, espera, reveal, Hoje all-done) |

`contentInsetAdjustmentBehavior="automatic"` não é detalhe: sem ele o ScrollView não recebe o
inset do `headerLargeTitle` e o conteúdo nasce atrás da barra (#186). Fica **dentro** do shell
para que nenhuma tela precise lembrar dele.

**`stage` é a tradução em código da §3.1 da direção.** Hoje o gradiente quente está montado à mão
em `capture.tsx` e no `WelcomeStage`; virar variante é o que permite Hoje e empty-state cheio
receberem a mesma luz sem copiar o `LinearGradient` de novo.

`FormScreen` **continua exportado**, como um alias fino de `<Screen variant="form">`. As 12 telas
que já o usam não param de compilar por causa desta PR; migram por toque, não por sweep.

### 3.1 `SheetScreen`

Os 5 sheets montam padding de quatro jeitos (`px-6 pb-8 pt-4`, `px-6 pt-4`, `gap-2 px-6 pt-4`,
`w-full gap-3 p-5`) apesar de `SHEET_SCREEN_OPTIONS` já estar centralizado no `_layout`. O shell
fecha o par: as **opções** do sheet moram no `_layout` (lei do `navegacao.md` §4.2 e da cerca
`check-sheet-presentation.js`), o **conteúdo** mora no `SheetScreen`.

```ts
interface SheetScreenProps { testID?: string; children: ReactNode; footer?: ReactNode; className?: string; }
```
Monta `px-6 pt-4 pb-8` + `gap-3`, e respeita o inset inferior. **Não** monta SafeAreaView de topo:
o sheet nativo já resolve isso, e foi essa duplicação que produziu as quatro versões.

---

## 4. Tipografia — o papel, não a grafia

Cinco grafias para "isto é um título" existem porque o `Text` aceita qualquer className e não
oferece nenhum papel. A escala **não muda** (28/22/17/15/12, cercada por
`check-arbitrary-font-size.js` e `spec-type-scale.py`); o que entra é o **nome do papel**.

```ts
type TextRole = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
```

| role | classes | uso |
|---|---|---|
| `display` | `text-3xl font-bold` (28) | palco emocional — um por tela, no máximo |
| `title` | `text-2xl font-bold` (22) | título de tela **sem** header nativo (funil) |
| `heading` | `text-xl font-semibold` (17) | cabeçalho de seção — **a grafia que estava em 5 versões** |
| `body` | `text-base` (17) | corpo |
| `label` | `text-sm font-medium` (15) | rótulo de campo, legenda de ação |
| `caption` | `text-xs text-ink-soft` (12) | apoio, disclaimer, timestamp |

`role` só define o **default**; `className` continua vencendo via `cn()`, então nenhuma tela
existente muda de aparência. A família de fonte continua saindo do **peso** (`Text.tsx`), que é a
decisão do #223 e não é reaberta aqui — os roles foram escolhidos para produzir a família certa
por consequência.

**`SectionHeader`** fecha o padrão onde ele mais aparece:

```ts
interface SectionHeaderProps { title: string; action?: { label: string; onPress: () => void }; testID?: string; }
```

---

## 5. Botões — fechar a colheita que `hierarquia-de-botoes.md` deixou escrita

Aquele doc mediu tudo e concluiu: **o token `confirm` existe, a variante não** — e por isso a lei
do teal *"nunca chegou a uma tela, e não foi por indisciplina"*. Aqui ela chega.

```ts
type ButtonVariant = 'primary' | 'primary-gradient' | 'confirm' | 'secondary' | 'ghost';
type ButtonSize = 'md' | 'lg';
```

| variante | papel | forma |
|---|---|---|
| `primary` | a ação que a tela existe para pedir — **no máximo uma** | pílula `primary` |
| `primary-gradient` | a mesma, quando a tela é palco (colheita do #606) | gradiente horizontal `primary-gradient-start` → `primary` |
| `confirm` | **registrar cuidado feito** (dose, vacina, peso) | pílula `confirm` teal, rótulo grafite |
| `secondary` | navegação, alternativa, saída | pílula branca + hairline `ink-mute` (#470) |
| `ghost` | terciária, recuo, "agora não" | transparente |

| size | altura | quando |
|---|---|---|
| `md` (default) | **48pt** (`h-12 px-5`) | tudo |
| `lg` | **56pt** (`h-14 px-6`), full-width | o gesto único e grande de uma tela dedicada |

**Duas decisões que aquele doc deixou marcadas como "devem gate" (§4), e que esta PR executa** —
declaradas aqui para que apareçam no gate em vez de passarem despercebidas:

- **N1 — `ghost` perde o laranja.** `buttonLabel.ghost` era `text-primary`, o que fazia uma saída
  em texto laranja virar um segundo CTA laranja na mesma tela. Passa a `text-foreground`.
  **Muda pixel em telas já aprovadas.**
- **N2 — o `lg` de 56pt** substitui a prosa "CTA gigante" da spec 02, que não tinha número e por
  isso não era conferível.

A cerca do §3 daquele doc (*`bg-primary` sólido com `onPress` só dentro do `Button`*) continua
valendo, e o `Chip` do §7 é o que finalmente dá destino ao que **não** é botão.

---

## 6. `TextField` — a porta que virou cerca

O campo de texto é o buraco mais caro do app: **a mesma string de className em 14 arquivos**, e
cada formulário reescrevendo o trio rótulo + input + erro à mão.

```ts
interface TextFieldProps extends Omit<TextInputProps, 'placeholderTextColor'> {
  testID: string;              // obrigatório — é campo, sempre é alvo de teste
  label: string;
  error?: string | null;
  hint?: string;
}
```

Monta: `<Text role="label">` · `<TextInput>` com a className canônica e
`placeholderTextColor` **fixo** em `ink-soft` (5,6:1 — `ink-mute` daria 3,8:1 e reprova AA para
texto normal) · `<FieldError>` quando `error`. `DateField` e `TimeField` passam a compor este
mesmo corpo, em vez de repetir a className por dentro.

Com ele, `check-textinput-placeholder-color.js` deixa de ser a única coisa segurando o contraste:
a cerca continua, mas passa a proteger o caso raro em vez do caso comum.

---

## 7. Os primitivos de exibição

Cada um substitui algo hoje escrito à mão entre 4 e 20 vezes.

| primitivo | API essencial | substitui |
|---|---|---|
| `ListItem` | `{ testID, title, subtitle?, icon?, status?, onPress?, chevron? }` | as linhas de lista remontadas em toda tela de saúde |
| `StatusChip` | `{ status: 'up_to_date'\|'due_soon'\|'overdue'\|'not_registered', label, testID? }` | o que a Saúde precisa para responder "está tudo em dia?" **sem navegar** (spec-12) |
| `Chip` | `{ testID, label, selected?, onPress?, icon? }` | 4 implementações (rating, trait, filtro, seleção) |
| `Banner` | `{ tone: 'info'\|'attention'\|'error'\|'success', message, title?, action?, testID }` | `DrPetErrorBanner` + os avisos inline soltos |
| `Loading` | `{ testID, label?, size? }` | **20** `ActivityIndicator` crus |
| `Skeleton` | `{ testID?, className? }` | `TypingShimmer` + `GenerationSkeleton`, hoje dois shimmers independentes |
| `Avatar` | `{ testID?, uri?, size?, fallbackPose? }` | retratos como `<Image>` cru, dimensionados caso a caso |

**`StatusChip` e a ADR 0007.** O status é **fato dirigido ao pet**, nunca julgamento do tutor —
`overdue` diz *"a dose do {nome} está esperando"*, jamais *"você esqueceu"*. A saliência médica não
tem teto (ADR 0007 regra 2), mas ela mora no **chip e no card**, nunca no mascote.

> **Nenhum token de cor novo nesta PR.** `overdue` usa o ponto `destructive` com rótulo
> `foreground` sobre `muted` — vermelho como *sinal*, não como *texto* (#D9695A sobre papel mede
> 3,4:1 e reprovaria AA). Um `destructive-ink` escuro resolveria melhor e **é decisão de paleta**,
> que não se toma dentro de uma PR de composição. Fica declarado, não escondido.

---

## 8. Composição — as regras que tornam o padrão cobrável

1. **`headerShown` mora no `_layout`.** Já é lei (`navegacao.md` regra derivada 3) e cerca
   (`check-header-shown-layout.js`). O shell nunca o declara.
2. **Uma tela = um `Screen`.** Telas com ramos (loading / erro / vazio / conteúdo) usam o **mesmo**
   `variant` nos quatro. Hoje `PetProfile` troca de shell entre o ramo de loading e o de conteúdo,
   e o resultado é a tela pulando quando os dados chegam.
3. **Estado vazio é `EmptyState`, estado de carga é `Loading`, erro é `Banner`.** Nenhum dos três
   é `<Text>` solto.
4. **Formulário não tem título desenhado** — o título é do header nativo (`navegacao.md` §4: os 6
   formulários são balde 2, com header sem `headerLargeTitle` porque o large title colapsa
   enquanto se digita).
5. **`role` em vez de grafia.** Título novo escrito como className avulsa é revisão reprovada.

---

## 9. Critérios de aceite — medidos em 2026-07-29

- [x] Zero `SafeAreaView` + `ScrollView` montados à mão em `src/screens/**` — todos via `Screen`.
      **Três exceções, todas com o motivo escrito no arquivo:** `ErrorBoundary` usa o
      `SafeAreaView` do *react-native* porque renderiza quando os providers podem estar mortos;
      `Onboarding/index.tsx` e `WelcomeStage` precisam de um `SafeAreaView` **transparente** e de
      ser irmãos, não filhos, para o céu diagonal de três paradas do welcome sobreviver — o
      `variant="stage"` pinta um gradiente vertical de duas paradas atrás de um fundo opaco.
      *A divergência é decidida, não esquecida.*
- [x] Zero `<TextInput>` cru — **0 arquivos** fora de `TextField.tsx` (eram 14).
- [x] Zero `ActivityIndicator` cru fora de `components/ui/` — **0 arquivos** (eram 20).
- [x] `ButtonVariant` inclui `confirm`; `MedicationCalendar`, o sheet de dose e o `DailyDigest`
      registram cuidado em teal e **não** renderizam `primary`.
- [x] Nenhum `gap-4` em `src/screens/**` — **0** (eram 13 ocorrências).
- [x] Nenhuma grafia avulsa de heading — `role` ou `SectionHeader` (eram 5 grafias).
- [x] As 5 telas com o comentário copiado do `FormScreen` passam a `variant="list"`, e o
      comentário some junto com o motivo dele.
- [x] Os 9 sheets passam a `SheetScreen` — o que revelou um defeito da classe #574 em vários
      deles: o `pb-8` media até a borda do sheet, não até a safe area, então a ação ficava sob o
      indicador de home.
- [x] `typecheck` **0** · `lint` **0** (14 cercas) · `test` **0** (160 suítes, 1484 testes),
      conferidos por **código de saída**, nunca por grep na saída.

**Dívida que as próprias cercas mediram encolhendo:** `headerShown` fora de `_layout` **2 → 0** ·
`StyleSheet` **6 → 2** · `text-[Npx]` **4 → 1** · importadores de `NinoMascot` em débito **4 → 1**.

**O que continua aberto, declarado em vez de escondido:** nenhum token de cor novo entrou, então
`overdue` carrega vermelho como *sinal* (ponto) e não como texto — um `destructive-ink` escuro
resolveria melhor e é decisão de paleta. `Chip` mantém `border-border` (1,23:1), divergindo do
princípio do #470 que moveu o `Button` para `ink-mute`; mudar isso repinta todo chip do app por
decreto de componente. As duas esperam o olho do Paulo, não mais código.

**A segunda pergunta** (`direction-aconchego-v2.md` §2): aguenta ficar ao lado da referência de
acabamento da tela? Critério é piso; referência é alvo.

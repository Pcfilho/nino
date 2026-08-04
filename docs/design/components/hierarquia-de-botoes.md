# Hierarquia de botões — a segunda colheita

**Por que esta é a próxima** (escolha minha, aprovada pelo Maestro): a hierarquia de botões é
**lei do pack desde o primeiro dia** e **nunca virou componente**. É a única regra do canon que
vaza continuamente — #257 é dela, e o parecer do #280 achou mais uma. A tese do DS por colheita
aplicada a si mesma: *lei sem porta vaza pela parede.*

| | |
|---|---|
| implementação | `apps/mobile/src/components/ui/Button.tsx` + `button-classes.ts` (3 variantes: `primary`, `secondary`, `ghost`) |
| referência de acabamento | `docs/design/prototypes/aconchego-morno-v2-final.html` — tela s8 (confirmar dose), a única superfície onde o **teal** aparece desenhado |
| doutrina | pack §1 (1 CTA laranja por tela) · spec 02 §3 (teal é a cor de confirmar saúde) · spec 06 §7 (ícone **ou** emoji, nunca ambos) |

---

## 1. A lei, e a razão de ela vazar

> **Um** CTA `primary` laranja por tela, no máximo · navegação e saída em **outline/branco** ·
> **confirmação de cuidado em teal `confirm`** · ação terciária em ghost.

A lei está escrita desde 2026-07-20. **Medi o app inteiro antes de escrever esta spec, e o
resultado explica o vazamento melhor do que qualquer argumento de disciplina:**

### O achado — a lei do teal nunca chegou a uma tela, e não foi por indisciplina

```
grep -rn "bg-confirm|colors.confirm" apps/mobile/src   →   ZERO ocorrências
grep -n "confirm" apps/mobile/src/constants/tokens.js  →   confirm: '#6BBBA7' ✅ existe
ButtonVariant                                          →   'primary' | 'secondary' | 'ghost'
```

**O token existe. A variante não.** Uma tela que queira obedecer à lei do teal **não consegue**
pelo componente — precisa largar o `Button` e montar um `Pressable` à mão. A lei não vaza por
descuido: **vaza porque não tem porta.**

E isso é, literalmente, a minha própria lei do #281 batendo em mim de novo: *"critério de token é
onde ele **aparece**, nunca onde ele é **declarado**"* — eu escrevi essa lei por causa do
`paper-warm` órfão no reveal, e o `confirm` estava órfão em `tokens.js` **o tempo todo**, com um
comentário descrevendo um botão que não existe em lugar nenhum.

### Dois teais com o mesmo hex — e não é erro (achado do Sherlock)

`tokens.js` tem **`confirm: #6BBBA7`** e **`success: #6BBBA7`**: duas cores, um valor. Decidi
**manter as duas**, com a regra escrita:

| token | papel | onde |
|---|---|---|
| `confirm` | **ação** — o botão que registra cuidado | superfície de `Button variant="confirm"` |
| `success` | **estado** — "em dia", dose dada, vacina registrada | dot, rótulo, chip de status |

**Por que não unificar, e o argumento é medido:** o `confirm` é a cor de uma superfície que
carrega **rótulo**, então ela está presa ao contraste — **grafite `#3E3A36` sobre o teal dá
4,99:1**, que passa AA com **pouca folga** (o mínimo é 4,5). Branco reprova (2,26:1), e é por isso
que o comentário do token diz "texto grafite". O `success` não carrega texto em cima: é dot e
rótulo *ao lado*. **No dia em que o botão precisar escurecer por acessibilidade, o `confirm` se
move e o `success` fica** — e um token só não conseguiria fazer as duas coisas.

**Cerca, porque o hex idêntico torna o erro invisível:** `confirm` só em elemento acionável,
`success` só em indicador de estado. Trocar um pelo outro não muda um pixel hoje e quebra a
divergência de amanhã.

*E uma observação do Sherlock que é melhor que a minha:* o comentário do token — *"botão de
confirmar (texto grafite)"* — **não é um token órfão, é a documentação de uma porta que nunca foi
construída.** Alguém descreveu o botão, no lugar certo, e o botão não veio.

### O segundo motivo: não há sistema de tamanho, então largar o componente é grátis

`Button` é `h-12 px-5`. **Nenhum botão feito à mão tem esse tamanho.** Sete combinações distintas
de padding em pílulas espalhadas por **8 arquivos** (contra 17 que usam `<Button>`):

| padding | ocorrências |
|---|---|
| `px-6 py-3` | 13 |
| `px-6 py-4` | 6 |
| `px-3 py-1` | 4 |
| `px-4 py-2` | 2 |
| `px-8 py-4` · `px-5 py-3` · `px-2 py-1` | 1 cada |

Quem larga o componente não sente que largou: o resultado *parece* certo isolado, e só o conjunto
denuncia. **Deriva de tamanho é invisível por tela e óbvia por app** — que é o motivo de ela nunca
aparecer num gate de screenshot único.

### O terceiro: a lei não é contável hoje

`app/capture.tsx` tem **8** ocorrências de `bg-primary`; `SingleReveal.tsx`, **5**. Parece
escândalo e **não é**: a maioria são *chips de seleção* e *estados marcados*, não CTAs. Só que
**nada no código distingue um CTA de um chip selecionado** — os dois são `bg-primary` num
`Pressable` arredondado. Enquanto for assim, "um CTA laranja por tela" **não é verificável**, nem
por grep nem por review: é uma regra que só existe no olho de quem lembra dela.

**É a tarefa central desta spec: tornar a lei contável.**

---

## 2. Os quatro papéis (e o que cada um promete)

O nome da variante é o **papel na tela**, nunca a cor. Cor é consequência.

| variante | papel | forma |
|---|---|---|
| `primary` | **a ação que a tela existe para pedir** — no máximo uma | pílula preenchida, laranja `primary` |
| `confirm` | **registrar cuidado feito** (dose, vacina, peso) | pílula preenchida, teal `confirm`, rótulo grafite |
| `secondary` | navegação, alternativa, saída | pílula branca `secondary` + hairline `border` |
| `ghost` | ação terciária, recuo, "agora não" | transparente, rótulo **`primary` hoje**; `foreground` **se a N1 do §4 passar no gate do Paulo** |

**Por que `confirm` é variante e não uma cor que se passa:** confirmar cuidado é um *papel
semântico* do produto — é o gesto de retenção do V1. Se a cor for parâmetro, ela vira decoração e
qualquer tela pode pintar qualquer botão de teal. Sendo variante, o teal só existe onde há
cuidado sendo registrado, e a regra fica cobrável por leitura do código.

**O laranja e o teal nunca aparecem na mesma tela como pares.** Se a tela registra cuidado, o
`confirm` é o gesto dominante e o `primary` não renderiza — como no sheet de dose (spec 02).

### Tamanho: dois, e só dois

| tamanho | altura | quando |
|---|---|---|
| `md` (padrão) | **48pt** (`h-12`) | tudo |
| `lg` | **56pt**, full-width | o gesto único e grande de uma tela dedicada (confirmar dose, spec 02 §3) |

Rótulo **17 semibold** (escala fechada). Alvo de toque mínimo 44pt — `md` já cumpre com folga.

---

## 3. Quando NÃO é botão

Metade da deriva medida no §1 é isto: coisas que não são botões usando roupa de botão.

| é | não é botão porque | usar |
|---|---|---|
| **chip de seleção** (rating, filtro, opção) | tem estado ligado/desligado; não executa, **escolhe** | componente de chip próprio — **nunca `bg-primary`**, o selecionado usa `accent`/borda |
| **linha de lista com chevron** | a linha inteira é o alvo | `Pressable` de linha (carteira, §5.3 do adendo) |
| **link de texto** | não tem superfície | `Text` com `accessibilityRole="link"` |
| **ícone solo** (fechar, compartilhar) | sem rótulo | botão de ícone, alvo 44pt |

> **A regra que torna a lei contável:** *`bg-primary` **sólido** em elemento com `onPress` só
> existe dentro do `Button`.*

**O escopo desta cerca é estreito de propósito, e eu já errei essa dose uma vez hoje.** A primeira
redação era *"zero `bg-primary` fora de `components/ui/`"* — e o Sherlock mostrou que ela **reprova
a main de hoje** (**21 ocorrências em 9 arquivos**) e acusa duas coisas que **não são botões**: a
**barra do gráfico** do `WeightCurve` (não-interativa) e um chip `bg-primary/10` do `DietPlan`.
Cerca que reprova o que é certo é desligada na primeira semana — foi a lição do
`spec-type-scale.py`, e eu repeti o erro no mesmo dia, na outra ponta.

Por isso a cerca tem três limites explícitos:

- **sólido**, não `/10` ou `/20` — tint de superfície não é botão;
- em elemento com **`onPress`** — o que não é tocável não é botão, e barra de gráfico não é botão;
- vale para **código novo e para o que for migrado**. O **baseline declarado é 21 ocorrências em
  9 arquivos**; a cerca protege contra crescimento, não reprova o passado. *Baseline não escrito é
  cerca que nasce vermelha e morre ignorada.*

**A cerca e o desenho não são a mesma régua** — e é preciso dizer isso, senão um mesmo arquivo
fica legítimo e proibido ao mesmo tempo. A cerca é **mecânica** (um grep: sólido + `onPress`); o
§3 é **desenho**. O que a cerca não pega ainda pode ser dívida: o tint `bg-primary/10` do
`DietPlan` **passa na cerca** (não é sólido) e mesmo assim **deve migrar** para `accent`/borda,
porque um chip selecionado em laranja disputa a atenção com o único CTA da tela. **Cerca é o piso
mecânico, não o teto do desenho.**

---

## 4. Decisões novas — **ainda devem gate** (cerca 1 da lei da colheita)

- **N1 — `ghost` perde o laranja.** Hoje `buttonLabel.ghost` é `text-primary`: numa tela que já
  tem um `primary` preenchido, o ghost vira **um segundo laranja**, e foi exatamente o que eu
  apontei no #280 (gradiente laranja + saída em texto laranja). Proposta: rótulo `foreground`.
  **Muda pixel em telas já aprovadas — por isso é decisão nova, não conserto.**
- **N2 — o tamanho `lg` (56pt) substitui a prosa "CTA gigante" da spec 02**, que hoje não tem
  número de altura e por isso não é conferível.

---

## 5. Censo de adoção

*Escopo da contagem: linhas com `rounded-full`/`rounded-pill` (pílulas). Uma varredura sem esse
filtro dá números maiores — o Sherlock conta 7 em `px-6 py-4` contra os meus 6 pelo mesmo motivo.
A conclusão não muda; registro a diferença porque número sem escopo declarado é número sem régua.*

**8 arquivos** montam pílula à mão. Classificação, para as issues nascerem separadas — e nem toda
ocorrência é dívida:

| arquivo | o que é | veredito |
|---|---|---|
| `app/capture.tsx` | 2-3 CTAs + chips de rating/seleção | **migrar os CTAs**; os chips esperam o componente de chip (§3) |
| `screens/Capture/components/SingleReveal.tsx` | CTA + chips + saída | idem |
| `screens/Capture/components/GuidedCapture.tsx` | CTA de captura (`px-8 py-4`, o maior do app) | **migrar** — é `lg` |
| `auth/SignUpSheet.tsx` | CTA com estado desabilitado por `bg-muted` | **migrar**; `Button` já tem `disabled` |
| `ShareFormatScreen` · `SharePickerSheet` | CTA de sheet | **migrar** |
| `screens/PetProfile/index.tsx` | pílula outline `bg-card` | **migrar** para `secondary` |
| `Onboarding/components/ProgressDots.tsx` | indicador de progresso | **legítimo** — não é botão |
| `screens/WeightCurve/index.tsx` | **barra de gráfico** em `bg-primary` | **legítimo** — não-interativa, não é botão (achado do Sherlock; faltava no meu censo) |
| `screens/DietPlan/index.tsx` | chip `bg-primary/10` | **migrar** — dívida de **desenho** (§3: o selecionado usa `accent`/borda); **fora do escopo da cerca**, que só vê sólido com `onPress` |

---

## 6. Critérios de aceite

1. `ButtonVariant` passa a ser `primary | confirm | secondary | ghost`; `confirm` usa o token
   `confirm` com rótulo grafite.
2. **Zero `bg-primary` sólido em elemento com `onPress` fora de `components/ui/`** (§3) — cerca
   mecânica de review, um grep. **Baseline declarado: 21 ocorrências em 9 arquivos**; a cerca vale
   para código novo e migrado.
3. Nenhuma tela renderiza dois `primary` ao mesmo tempo.
4. Tela que registra cuidado usa `confirm` e **não** renderiza `primary`.
5. Todo botão tem **48pt**; nenhum padding avulso. **O tamanho `lg` de 56pt só é cobrável depois do gate da N2 (§4)** — até lá, o "CTA gigante" da spec 02 segue sem número, e isso está declarado em vez de escondido.
6. Rótulo 17 semibold, da escala fechada (`spec-type-scale.py` cobre o doc; `tokens.js` cobre a
   classe).
7. Chip de seleção não usa `primary` — **nem sólido nem tint (`/10`)**; o selecionado usa
   `accent`/borda (§3). Este é critério de **desenho**, lido por olho: o tint não é pego pela cerca
   do item 2. O chip do `DietPlan` é a dívida declarada no §5.
8. Ícone **ou** emoji no rótulo, nunca ambos (spec 06 §7 / #257).

**Segunda pergunta:** aguenta ficar ao lado da tela s8 do protótipo — a única onde o teal aparece
desenhado, e que é a razão desta colheita existir?

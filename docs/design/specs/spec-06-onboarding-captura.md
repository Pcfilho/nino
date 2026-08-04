# Spec 06 — Onboarding & Captura (o corredor do hook)

> Frida (Design Director) · 2026-07-21 · Spec da fila do Direction Pack v1 (§5).
> Alimenta a **#230** (blobs + moldura/dica/shutter + microcopy; o 3º critério — empty
> states — já é a spec 03). Referências: tour build 7+
> (`.context/tour-build7/12-onboarding-1-welcome.png`, `13-consent-lgpd.png`,
> `14-capture-screen.png`, `16-capture-reveal.png`), protótipo s1/s2/s3, ADR 0002
> (aha-first), pack §3.3 (mascote protagonista no onboarding), #219 (cards de arquétipo).
> Gate final: screenshot aprovado pelo Paulo antes do merge.
>
> **Emenda 2026-07-21** (review de spec-conformidade do PR #266): §2 corrige o tamanho da
> microcopy (13 não existe na escala de tokens — erro meu); §4 fixa a copy da dica e o
> escopo real da barra da câmera; §5 troca o substituto do estado `working`; §8 promove a
> critério três itens que viviam só na prosa — e por isso não foram construídos.
> Doutrina: **o que não está no critério, não existe.**
>
> **Emenda 2026-07-22 — o funil v2 vira canon (#336).** O Paulo fechou num grill a spec
> completa do onboarding v2. Ela vivia só numa nota do canvas
> (`onboarding-v2-spec-acordad`), e **lei que não está no repo não é cobrável em review** —
> o mesmo diagnóstico da colheita de botões: *lei sem porta vaza pela parede.* Esta emenda
> transcreve o acordo: **§2** perde os cards de arquétipo (cortados no #300); **§6** troca o
> paredão de consent por bottom sheet no CTA; entram **§9** (o funil inteiro + a tela de
> prova), **§10** (leis transversais), **§11** (decisões recusadas, com o motivo), **§12**
> (lacunas declaradas) e **§13** (critérios do funil v2).
> **Estatuto: isto é canon acordado com o Paulo, não proposta minha.** O que a nota não
> resolve está no §12 como lacuna aberta — não preenchido por conta.

## 1. Diagnóstico (tour 2026-07-21)

O corredor foto→cartoon é onde o funil ganha ou perde os >70% de conclusão. Estado real:
- **Welcome (formSheet):** mascote real ✓, mas estático, sem blobs, sem microcopy de
  confiança; card "Aconchegado" quebra em "Aconchega do"; ícone do "Curioso" renderiza
  como círculo tracejado (parece asset faltando); cards raspam a borda (#219).
- **Captura pré-câmera:** ~70% da tela vazia ("Captura" + 4 botões no rodapé); botão
  "Tirar foto" com **ícone E emoji duplicados** (📷📷); botões dev visíveis.
- **Reveal (stub):** sem imagem (pré-condição da spec 01/#231, já rastreada).

## 2. Welcome (protótipo s1 adaptado ao formSheet atual) — **sem arquétipos** (emenda 2026-07-22)

> **Referência de acabamento (Aconchego v2):**
> [Gentler Streak](https://mobbin.com/screens/442e3bd8-7503-4976-937f-a1e5d8e43939) e
> [Tolan](https://mobbin.com/screens/aa36dd2f-98c3-4a72-81ea-6c983e2bf6c4) — o personagem
> está num *lugar* (céu em gradiente, chão sugerido), não sobre um fundo.
> *Critério evita o errado; referência exige o bom.*

```
[2 blobs ambiente atrás do mascote: sage alpha ~0.28 (topo-esq) e mint alpha ~0.22
   (baixo-dir) — formas ORGÂNICAS E ASSIMÉTRICAS em `<Path>` SVG, cada uma com contorno
   próprio (emenda Aconchego v2: dois círculos com alpha não são blobs), sólidos, sem glass]
[NinoGuide variant="stage" (emenda 2026-07-27) — mascote 160pt com floatY contínuo lento
   (4.8s, ±4pt: a amplitude é proporcional ao mascote, nino-guide.md §2.3) — posicionado
   ROMPENDO a borda de pelo menos um dos blobs, nunca inteiramente contido]
[a fala inteira do Nino DENTRO do balão do stage, uma frase só:
   "Oi, eu sou o Nino. Me mostra uma foto do seu pet e eu desenho ele pra você."
   — as duas metades eram título 28 + subtítulo soltos]
[SEM cards de arquétipo — cortados no #300 (efeito ilegível + promessa quebrada).
   O espaço que eles ocupavam vira RESPIRO, não outro widget: o welcome é a tela
   mais curta do funil e a única coisa que ela precisa fazer é entregar o CTA]
[CTA laranja "Quero conhecer meu pet" (mantém) — o toque abre o consent em
   bottom sheet (§6), e só depois dele vem a permissão nativa de câmera]
[microcopy de confiança 12 (`text-xs`) ink-soft: "Grátis e sem cadastro · leva menos de 30s"
   — ATENÇÃO: a segunda metade dessa frase é lacuna aberta, ver §12.3]
```

**Emenda 2026-07-27 — o Nino do welcome fala num balão (decisão do Paulo, no simulador).** Esta
seção mandava um hero MUDO de 176-234pt com título e subtítulo soltos embaixo. O diagnóstico dele
é a lei do anfitrião aplicada a esta tela: ela **pede** uma foto, e a copy já era primeira pessoa
do Nino — logo tem fala, e fala mora no balão. O welcome vira `NinoGuide variant="stage"`
(`nino-guide.md` §2.2), e o §1 daquele canon perdeu a exceção que abria para esta tela. Duas
consequências que este PR mediu e vale registrar aqui: (a) a caixa do mascote caiu de 176 para
160pt, e as âncoras dos blobs seguem essa caixa — a folga de corte na borda da tela (§8) continua
sendo 24pt, porque a conta parte da caixa e não de um pixel fixo; (b) o CTA subiu para dentro do
bloco centrado, a 32pt do balão, porque com ele colado no rodapé sobravam ~202pt de vazio entre a
fala e a resposta num 393×852. **Gate: shot aprovado pelo Paulo.**

**Por que os arquétipos morreram, e o que isso obriga:** o #300 cortou os três cards porque o
arquétipo escolhido **não se manifestava no cartoon devolvido** — a tela prometia influência
sobre o resultado e não entregava. Essa não é uma exceção do welcome, é a lei geral do §10.2:
*toda pergunta do Nino tem que se manifestar visivelmente no que ele devolve.* Qualquer
proposta futura de repor uma escolha aqui responde primeiro a essa lei.

floatY roda no welcome porque aqui o mascote é PROTAGONISTA (pack §3.3) — exceção
consciente à regra "empty = anfitrião discreto" da spec 03. Reduce Motion → estático.

Os alphas 0.28/0.22 dos blobs são **valores de referência**, não um par fixo: matizes de
luminância e saturação diferentes não pesam igual no mesmo alpha (mesma regra da spec 03
§2 — uma família de blob de ambiente no app inteiro, verificada por percepção no shot).

Notas de escala (emenda pós-#266): a escala fechada dos tokens é **28/22/17/15/12** — não
existe tier 13; a microcopy é `text-xs` (12). E "4.8s" é o **ciclo completo** de subida e
descida: uma sequência de dois legs de 2.4s com `reverse` dobra o período pra 9.6s e o
float some da percepção.

## 3. Captura — pré-câmera (a tela vazia vira convite)

```
[mascote 96-120pt (expressão `resting`) + balão curto:
   "Uma foto de frente, com luz, e eu cuido do resto ✨"]
[dicas em 3 chips-ícone horizontais: ☀️ luz natural · 👀 de frente · 🐾 rostinho inteiro]
[CTA laranja: ícone SF "camera.fill" + "Tirar foto" — REGRA NOVA de design system:
   botão usa ícone OU emoji no título, NUNCA os dois (mata o 📷📷)]
[secundário: "Escolher da galeria" (outline, ícone SF photo)]
[botões dev ("Gerar cartoon (dev)" etc.): só em __DEV__ — nunca em build de loja]
```

## 4. Câmera ativa (protótipo s2 — o que a #230 já pede, precisado)

- Moldura **squircle tracejada** pêssego (`accent`, radius 42, borderCurve continuous) com
  silhueta-guia do focinho ao centro; dica "Encaixe o focinho aqui 🐾" **flutuando sobre a
  câmera** num painel blur leve (caso canônico de controle sobre mídia — via
  `FloatingSurface`, único glass do corredor).
- **A copy da dica descreve a forma real da moldura.** `capture.guidedHint` nasceu
  dizendo "dentro do **círculo**"; com a moldura squircle isso vira mentira de interface —
  a copy vigente é "Encaixe o focinho aqui 🐾" (pt/en). Regra geral: copy que nomeia forma
  muda junto com a forma.
- **Shutter = círculo branco clássico** 78pt com anel translúcido — reconhecível sem ler.
  "Galeria" e "Virar" como ícones laterais menores (o voltar é o terceiro ícone, do mesmo
  tamanho — barra de 3 ícones + shutter, nunca pílula com texto).
- Validar em device físico (simulador não tem câmera — ressalva da própria #230).

## 5. Gerando (ponte pra spec 01)

Mantém o skeleton existente e adiciona o mascote em `working` + mensagens rotativas
("escolhendo os melhores pincéis ✨" …) — padrão Duolingo-loading do pack §3.3. A chegada
do resultado segue a coreografia da spec 01.

**Substituto enquanto `working` não existir (emenda pós-#266):** o pipeline de assets só
gera `resting`/`happy`/`celebrating` hoje. O substituto é **`happy` + floatY**, nunca
`resting`: esses 20–40s são o pico de ansiedade do funil e a cara de repouso lê como app
dormindo exatamente quando ele deveria parecer trabalhando pra você. Quando o `working`
entrar no bundle, troca de uma palavra.

## 6. Consent LGPD — **bottom sheet no CTA** (emenda 2026-07-22, #338)

Continua sendo funcional e sóbrio: texto + ações claras, tipografia/espaçamento do sistema —
consent não é lugar de festa. **O que muda é onde ele acontece.**

Hoje o consent é um **paredão bloqueante dentro de `/capture`**: o usuário toca o CTA do
welcome, cai numa tela cheia de texto jurídico e ainda não viu o app fazer nada. Passa a ser
**bottom sheet disparado pelo CTA** (welcome §2 ou tela de prova §9.2), e só depois dele vem a
**permissão nativa de câmera**.

A ordem tem razão de estatuto, não de estética: **o consent é a única pergunta permitida antes
do valor porque é obrigação legal, não escolha de produto** (§10.1). Um sheet mantém a tela de
trás visível — o usuário nunca perde de vista o que estava fazendo — e o consent deixa de ser
"mais uma tela do funil" para ser o que é: a confirmação de um passo que ele já pediu.

## 7. Tokens e regras novas

- **Nenhum token novo**: blobs = `sage`/`mint` com alpha via style (são as cores com
  transparência, não cores novas); moldura = `accent`.
- **Regra de design system (vale pro app todo, entra no guia):** ícone OU emoji por botão,
  nunca ambos; ícones de UI = SF Symbols, uma família, filled para estados
  ativos/selecionados (já era fundamento do pack §1 — aqui vira regra explícita porque o
  tour pegou a violação).

## 8. Critérios de aceite — o corredor de captura

> Esta lista cobre o **acabamento do corredor** (welcome, pré-câmera, câmera, gerando). Os
> critérios do **funil v2** — ordem das telas, tela de prova, leis transversais — estão no
> **§13**. As duas listas valem juntas; nenhuma revoga a outra.

- [ ] Welcome: blobs + floatY + microcopy de confiança. **Sem cards de arquétipo** (§2 /
      #300) — e o espaço deles é respiro, não substituição por outro widget.
- [ ] **Os blobs são formas orgânicas assimétricas, não círculos** (§2, emenda Aconchego v2):
      usa **blob-c** (sálvia, topo-esquerda) e **blob-d** (menta, baixo-direita) do apêndice
      §6c de `direction-aconchego-v2.md` — contornos diferentes entre si, não a mesma forma em
      duas cores. Critério mecânico: **razão raio máx/mín ≥ 1.25** em cada um, **medida a
      partir do centroide de área da forma** (§6c) — não do centro do `viewBox`.
- [ ] **O mascote rompe a borda de pelo menos um blob** (§2) — verificável no shot. *(A lei do
      pack admite a alternativa "moldura vira palco"; no welcome os blobs são ambiente, não
      cena, então aqui vale romper.)*
- [ ] **Ambiente sangra pela borda da TELA, e não encolhe na troca de forma** (emenda
      2026-07-21): cada blob é **cortado por pelo menos uma borda da tela** — contorno
      inteiramente visível é objeto parado no canto, não ambiente. E a substituição
      círculo→`<Path>` **não pode reduzir a presença**: as âncoras da spec se referem à borda
      **visível do blob** (bounding box do path), não à caixa do SVG — um path ocupa ~62-66%
      da área do seu quadro, o círculo ocupava 78.5%, então manter a caixa encolhe a forma
      sem ninguém decidir isso. Verificação no shot: a largura visível de cada ambiente é
      **≥ a do build atual** (sálvia ~148pt · menta ~126pt).
- [ ] **Grão e sombra só no conteúdo** — nenhum efeito de matéria assado no chrome (header,
      tab bar, sheets), que fica nativo; e o efeito respeita Reduce Transparency.
- [ ] Pré-câmera: mascote + chips de dica; botões sem emoji duplicado; dev-only atrás de
      `__DEV__`.
- [ ] Câmera: moldura squircle tracejada + dica em painel glass sobre a câmera + shutter
      circular clássico (confirmado em device físico).
- [ ] **Câmera: silhueta-guia do focinho dentro da moldura** — moldura sozinha não diz o
      que encaixar (§4). *Ficou de fora da #230 por viver só na prosa: **issue #269**.*
- [ ] **Câmera: barra de 3 ícones (voltar · galeria · virar) do mesmo tamanho ao redor do
      shutter** (§4), nenhum deles como pílula com texto. *Idem: **issue #269**.*
- [ ] **Copy da dica casa com a forma da moldura** — nenhuma copy fala em "círculo" com
      moldura squircle (§4), pt e en. *Agrupado na **#269** (a troca da copy também sai
      como fix pré-gate no #266 — se chegar por lá, este item nasce fechado).*
- [ ] Gerando: mascote `working` — ou **`happy` + floatY** enquanto o asset não existir,
      nunca `resting` (§5) — + mensagens rotativas sobre o skeleton atual.
- [ ] Reduce Motion: sem floatY/stagger em todo o corredor.
- [ ] Screenshots (welcome, pré-câmera, câmera, gerando) para o gate do Paulo.

---

# O funil v2 — canon do grill de 2026-07-22

> **Estatuto:** as seções §9 a §13 transcrevem a spec **acordada com o Paulo** no grill de
> 2026-07-22 (nota `onboarding-v2-spec-acordad`). São **canon**, não proposta de design.
> Onde a nota não decidiu, o §12 declara a lacuna em vez de preenchê-la.

## 9. O funil

### 9.1 O mapa

| # | tela | momento | issue |
|---|---|---|---|
| 1 | **Welcome** — Nino se apresenta, promessa curta, sem arquétipos | antes do valor | #337 |
| 2 | **Prova** — exemplos antes/depois (§9.2) | antes do valor | #337 |
| 3 | **Consent LGPD** — bottom sheet no CTA (§6) → permissão nativa de câmera | antes do valor | #338 |
| 4 | **Captura guiada** — moldura squircle + silhueta do focinho (§4) | **o valor** | #230 · #269 |
| 5 | **Espera** — spec 13 / #317 (§9.3) | **o valor** | #317 · #339 · #345 |
| 6 | **Reveal** — cartoon salvo local, compartilhar/salvar livres (§9.4) | **o valor** | #340 |
| 7 | **Rating de likeness** → 2ª tentativa **ou** review prompt (§9.4) | **o valor** | #342 · #343 |
| 8 | **Nome do pet** — o Nino pergunta **depois** do reveal | depois do valor | #341 |
| 9 | **Signup** ancorado no nome, **com saída visível** | depois do valor | #341 |
| 10 | **Entrevista do Nino** — confirma a vision + idade + peso + vacinas | depois do valor (M2) | #346 |
| 11 | **Plano de cuidado** — o Nino devolve o primeiro plano e entrega a casa | depois do valor (M2) | #346 |

**A regra que ordena a tabela:** antes do valor, **só o indispensável** — e o único
indispensável que existe é o consent, porque é obrigação legal (§10.1). Tudo que o produto
quer saber vem **depois** do reveal, quando já houve troca. A pesquisa que sustentou isso
(Mobbin, 1.460 fluxos: média de 25 telas, fluxos longos convertem bem) não autoriza um funil
curto — autoriza um funil **longo do lado certo do valor**.

### 9.2 A tela de prova (nova)

Exemplos **antes → depois**: a foto real de um pet ao lado do cartoon que o Nino devolveu.

> **Lei da vitrine:** os exemplos são **resultados médios reais**, nunca cherry-pick, e
> **pelo menos um é vira-lata**.

Não é modéstia: **a vitrine calibra a expectativa contra a qual o reveal dele será julgado.**
Um mural com os cinco melhores resultados de mil gerações transforma um cartoon bom num
cartoon decepcionante — e promessa quebrada é **exatamente** o erro que matou os arquétipos
(#300). O vira-lata obrigatório existe porque um mural só de raças puras e fotogênicas é
cherry-pick por outro caminho: o pet mediano brasileiro precisa se ver ali.

*Acabamento (moldura, quantidade de pares, formato da transição antes/depois) e a origem dos
assets: **lacuna declarada, §12.1.***

### 9.3 A espera (spec 13 / #317)

A tela é da **spec 13** — aqui ficam só as leis do funil que incidem sobre ela:

- **Nenhuma interação de teclado — só tap**, que é interrompível sem perda. A imagem pode
  chegar no meio de qualquer digitação (é a razão de o nome do pet ter ido para depois do
  reveal, §11.1).
- **Nenhum pedido de push** e **nenhum convite para sair** (§10.3 e §11.2).
- Se o usuário sair sozinho, o job é retomado pelo `anonSessionId` ao reabrir (#339). **Rede
  de segurança calada, não anunciada** — anunciar a rede é convidar a cair nela.
- A copy da spec 13 interpola `{nome}`, que nesta ordem **ainda não existe**: precisa de
  variante sem nome (#345).

### 9.4 Reveal, rating e o que cada resposta abre

- O cartoon é **salvo localmente assim que chega** (#339) — antes de qualquer pergunta.
- **Compartilhar e salvar são livres, sem conta** (#340). O print é o canal de aquisição;
  cobrar pedágio nele mata o motor viral, e o usuário contorna com screenshot de qualquer
  jeito. **O signup vende continuidade — Nino, carteira de vacina, Dr. Pet — nunca a custódia
  do arquivo** (§11.5).
- **Watermark "Feito com Nino" fora da arte** (não sobre o desenho) e **também na imagem
  salva localmente**, não só na compartilhada: o arquivo salvo circula igual ao compartilhado.
  *Desenho do watermark: lacuna declarada, §12.2.*
- **Rating de likeness** ("é o mesmo pet?"):
  - **Negativo →** 2ª tentativa guiada (#342): o Nino **assume o erro** e pede uma foto melhor
    com dica específica. Sai do contador de regeração (o erro foi nosso, a cota é dele). O
    **review prompt fica bloqueado** neste caminho.
  - **Positivo, ou compartilhou, ou salvou →** aí sim o review prompt (#343).

### 9.5 Depois do valor

Nome → signup → entrevista → plano de cuidado. Duas leis com dono:

- **Signup com saída visível.** Vem da pesquisa (Ross, +131% de ativação) e vale também para
  os estados degradados: em nenhum momento a única porta é para a frente.
- **A entrevista é do Nino, não do formulário** (#346): o mascote pergunta, confirma o que a
  vision já viu (raça, cor, pelo) e acrescenta idade, peso e "vacinas em dia?". **Tudo
  pulável.** Curiosidade de raça curada entre as respostas (#348) — e **nunca afirmação
  clínica**, que é território do Dr. Pet com disclaimer CFMV (§10.5).

### 9.6 A volta do usuário anônimo (M2, #347)

Casa anônima com o cartoon dele — **não repete o funil**. "Fazer outro" abre um sheet que
pergunta **de quem** ("do mesmo pet" / "de outro pet") **antes** de perguntar **por quê**; só o
ramo "do mesmo pet" pergunta o motivo, reusando `RATING_TAGS`. Perguntar o motivo primeiro
enviesa o dado e estraga o momento de quem só queria o cartoon do segundo pet — e a pergunta
na ordem certa passa a medir, de graça, quantos usuários têm mais de um pet.

## 10. Leis transversais (valem no funil inteiro)

1. **Nenhuma pergunta antes do valor além do consent** — e o consent entra por obrigação
   legal, não por escolha de produto.
2. **Toda pergunta do Nino tem que se manifestar visivelmente no que ele devolve.** Senão é
   coleta disfarçada de entrevista, e o usuário sente. *É a lei que matou os arquétipos.*
3. **Permissão de notificação nunca no funil** — pertence ao **1º lembrete de saúde** (ADR
   0002). O iOS dá **um tiro só**, e esse tiro é o canal de retenção do negócio
   (vacina/medicação). Gastá-lo no onboarding troca o ativo de retenção por uma conveniência
   de uma sessão.
4. **Nenhum 429 chega ao usuário como erro cru** — degradação elegante obrigatória em todos os
   cenários, **e ela não pede push** (#344). O Nino é honesto sobre a espera; não vira
   pretexto para arrancar a permissão que a lei 3 protege.
5. **Curiosidade de raça nunca é afirmação clínica** — isso é Dr. Pet, com disclaimer CFMV.

### 10.6 Cotas de geração — reserva mínima para a aquisição (#335)

**Decisão do Paulo, 2026-07-22 — opção (a): o teto global fica em 25/dia.** A partição **não
aumenta o gasto**; muda **quem é sacrificado quando aperta** — que era a justificativa da
partição desde o começo, e agora os números a sustentam.

O problema que ela resolve: hoje o pool é **único** (`GENERATION_DAILY_GLOBAL_LIMIT = 25`,
`apps/api/src/config/env.ts:24`), e oito curiosos regerando 3× queimam 24 slots e **derrubam a
aquisição do dia inteiro** — inclusive quem chegou pelo print "Feito com Nino". A porta de
entrada paga por quem já entrou.

**A mecânica — e a assimetria é o ponto:**

1. **Teto global preservado: 25/dia.** Nenhum desenho de reserva pode elevá-lo.
2. **A regeração tem teto próprio, *abaixo* do global** — sempre sobra fatia para sessão nova.
3. **A aquisição pode usar a capacidade ociosa da regeração.**
4. **A regeração nunca invade a reserva da aquisição.**

> Os itens 3 e 4 **não são simétricos de propósito.** Reserva que pode ser tomada emprestada nos
> dois sentidos não é reserva, é sugestão — e voltaria a ser o pool único com outro nome. A
> assimetria é o que faz "reserva mínima" significar alguma coisa.

**Os valores: reserva de aquisição 15/dia · teto de regeração 10/dia** (preservam a proporção
25:15 ≈ 62% aplicada sobre o total de 25). Ficam em env var **porque operação precisa de
manopla, não porque sejam palpite**: **são os números que o app entrega**, e trocá-los é
mudança de produto que passa por decisão declarada — nunca edição silenciosa de variável.

**Por que 25 e não 40** (contexto que sustentou a escolha): a US$ 0,15–0,20 por geração
completa, os R$ 100 de budget da época davam ~100–130 gerações. Teto de 40/dia queimava o saldo em
~3 dias contra ~4–5 com 25/dia. E enquanto o budget cap real do GCP (**#117**) não existir, **este
teto é o único freio de gasto do projeto** — motivo pelo qual ele não sobe sem que o cap exista.

> **A premissa de saldo desta justificativa caducou, o número não** (#359, 26/07/2026).
> O budget declarado subiu para **US$132/mês ≈ R$720**, que é exatamente o que 25/dia custa — então
> "queima o saldo em ~4–5 dias" deixou de valer. **25/dia continua sendo o teto por decisão**, e a razão de
> não subir passou a ser o custo, não o esgotamento: cada +1/dia são ~US$5,3/mês a mais. O caminho
> para dar mais volume sem mexer no teto base é a campanha com `--cap-usd`
> (`docs/backend/generation-campaign.md`). Aritmética: `docs/backend/provider-spend-monitoring.md`.

**Degradar sempre**: cota esgotada é estado desenhado, não exceção — sem erro cru e sem pedir
push (§10.4).

## 11. Decisões grelhadas e **recusadas** — e o que impede cada uma de voltar

> Uma decisão morta volta em um mês com outro nome se o repo guardar só o resultado e não o
> motivo. Cada linha abaixo tem o motivo **e** a lei que a barra na volta.

| # | recusada | motivo | o que a barra |
|---|---|---|---|
| 11.1 | **Nome do pet durante a espera** | a imagem pode chegar no meio da digitação | §9.3: na espera, **só tap** — nenhuma interação de teclado |
| 11.2 | **"Pode sair que te avisamos" + push na geração** | gasta o tiro único da permissão **antes** de entregar valor, e convida a plateia a sair no clímax | §10.3 (push nunca no funil) + o retomar-por-`anonSessionId` (#339), que resolve o problema **de graça e calado** |
| 11.3 | **Câmera como primeira tela** | a primeira impressão vira prompt de permissão + texto jurídico, sem nunca dizer o que o app faz | §9.1: welcome e prova vêm antes; o consent é sheet **no CTA**, não portaria |
| 11.4 | **Review prompt no primeiro reveal, sempre** | gasta ficha (**3 por 365 dias, cegas**) em usuário sobre quem não se sabe nada — inclusive se o cartoon ficou bom | §9.4: só após **gesto de satisfação observável**; **bloqueado** após rating negativo |
| 11.5 | **Segurar o cartoon como refém do signup** | mata o print que traz gente nova, e o usuário contorna com screenshot | §9.4: compartilhar/salvar **livres sem conta**; o signup vende continuidade, não custódia |
| 11.6 | **"Não gostou da primeira geração?" como pergunta de abertura** | enviesa o dado e planta insatisfação em quem só queria outro cartoon | §9.6: o sheet pergunta **de quem** antes de **por quê** |
| 11.7 | **Nomear o mascote** (analogia Finch/Bean) | o pet do usuário **já tem nome** — digitar o nome dele não é inventar um vínculo, é registrar um | §9.1: o único nome coletado é o do pet, e depois do reveal |

## 12. Lacunas declaradas (o que a spec acordada **não** resolve)

> Registradas em vez de preenchidas: preencher em silêncio é decisão nova sem gate.

1. **Assets da tela de prova (§9.2).** A lei exige resultados **médios reais** — logo os pares
   antes/depois têm de sair do pipeline de verdade, e o crédito Gemini/Nano Banana está
   **zerado (429)**. Falta decidir: quantos pares, quem os gera e quando, e o que a tela mostra
   enquanto eles não existem. **Nenhuma issue do roadmap assume geração de asset novo.**
2. **Desenho do watermark (§9.4).** "Fora da arte" fixa o *onde não*; falta o *como*: faixa
   inferior ou margem?, altura e tipografia, token de cor, e se a faixa altera a proporção do
   arquivo salvo (uma faixa somada muda o enquadramento que a pessoa vê no rolo da câmera).
3. **A promessa "leva menos de 30s" (§2) contra a espera real.** O §5 desta spec diz que a
   geração leva **20–40s**, e o funil ainda soma captura + consent + permissão. A microcopy do
   welcome pode estar prometendo um número que o funil não cumpre — e **promessa quebrada é a
   lei que matou os arquétipos**. Precisa de decisão do Paulo: mudar o número, tirar o número,
   ou medir o funil real antes de prometer.
4. *(nit)* A nota chama o CTA do welcome de "Quero do meu pet"; a copy vigente é **"Quero
   conhecer meu pet"** (§2). Mantive a vigente por ser a que está no protótipo e no build —
   se a forma curta era intencional, é troca de uma string.

**Fechada — os números da cota (2026-07-22).** Esta lista teve uma quarta lacuna: a partição de
cota carregava a justificativa *"não muda o custo total"* junto de números que **elevavam o teto
diário de 25 para 40**. A justificativa vinha de uma proposta e os números de outra; ficaram
juntos por acidente de registro, e eu transcrevi os dois sem conferir a conta. **Declarada como
lacuna, foi ao gate e voltou decidida em horas** (§10.6, opção (a) — teto global preservado).
Registro o ciclo porque ele é o argumento de existir esta seção: *lacuna declarada vira decisão;
lacuna preenchida em silêncio vira lei errada que ninguém sabe que precisa revisar.*

## 13. Critérios de aceite — funil v2

- [ ] **Ordem das telas** igual ao §9.1; nenhuma pergunta antes do reveal além do consent.
- [ ] **Welcome sem cards de arquétipo** e sem widget substituto no lugar deles (§2 / #300).
- [ ] **Tela de prova existe** e seus exemplos são **resultados médios reais, com ≥ 1
      vira-lata** — verificável: a origem de cada par está registrada na issue (#337), e
      nenhum deles é escolhido por ser o melhor (§9.2).
- [ ] **Consent é bottom sheet disparado pelo CTA** — não existe tela de consent bloqueante
      dentro de `/capture` (§6 / #338).
- [ ] **Nenhuma chamada de permissão de notificação em todo o corredor do onboarding** —
      cerca mecânica: zero referências a `requestPermissionsAsync` de notificações nas rotas
      do funil (§10.3).
- [ ] **Nenhuma interação de teclado na tela de espera** — zero `TextInput` na rota da espera
      (§9.3).
- [ ] **Compartilhar e salvar funcionam sem sessão autenticada** — testável deslogado (§9.4).
- [ ] **Watermark presente na imagem salva localmente**, não só na compartilhada, e **fora da
      arte** (§9.4; desenho pendente do §12.2).
- [ ] **Review prompt não dispara sem gesto de satisfação** (positivo · compartilhou · salvou)
      e **fica bloqueado após rating negativo** (§9.4 / #343).
- [ ] **Nenhum 429 aparece como erro cru** em nenhum cenário, e o estado degradado **não pede
      push** (§10.4 / #344).
- [ ] **Toda pergunta feita ao usuário se manifesta no que o Nino devolve** — cada pergunta
      nova em PR responde onde ela aparece no resultado (§10.2).
- [ ] **Signup tem saída visível** e não retém o cartoon (§9.5).
- [ ] **Curiosidade de raça sem afirmação clínica** (§10.5 / #348).
- [ ] **Teto global continua 25/dia** — a partição não eleva o máximo diário (§10.6 / #335).
- [ ] **A reserva de aquisição é intocável pela regeração**, e a aquisição pode usar a ociosa da
      regeração — **a assimetria é o critério**, não um detalhe de implementação (§10.6).
- [ ] **Os valores entregues são reserva 15 · regeração 10** (§10.6). Qualquer outro número no
      PR é mudança de produto e volta com pergunta.
- [ ] As lacunas do §12 continuam **declaradas** — quem as fechar fecha por decisão registrada,
      não por preenchimento silencioso.

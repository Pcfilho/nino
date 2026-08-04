# Design Direction Pack v1 — Nino

> Frida (Design Director) · 2026-07-20 · Entregável 1 do terminal de design.
> Fontes: protótipo `prototypes/aconchego-morno-v2-final.html` (spec visual vigente) ·
> `tokens.js` (fonte única de cor/tipo/forma) · gap analysis da Lupa (#223, 2026-07-20) +
> tour de screenshots build 7+ (Lupa, este pack) · teardown Duolingo×Finch do Pesquisador
> (`docs/research/mascot-teardown-duolingo-finch.md`) · refs Mobbin em `.context/mobbin/` ·
> `docs/design/native-ios-liquid-glass.md` (mapa aprovado pelo Paulo 19/07) · nota canvas
> `design-liquid-glass-nino-g`.
>
> **O que este pack é:** a direção de design do V1 ponta-a-ponta — gap analysis, mapa do
> mascote, mapa de Liquid Glass e a fila de specs por tela. **O que não é:** spec detalhada
> de tela (essas saem uma a uma, na ordem da §5). O gate visual de cada tela segue sendo do
> Paulo, por screenshot, antes do merge.

---

## 0. Sumário executivo — as cinco direções

1. **A fundação está ganha; a lacuna é composição.** Tokens, tipografia, radius, tab bar
   nativa e formSheets já batem com a spec (achado central da Lupa no #223, confirmado no
   build 7+). O que falta não é trocar cor — é **hierarquia de botão, ilustração contextual
   (blobs/mascote), estados vazios com alma e celebração**. Fase 3 é sobre compor, não
   refazer.
2. **O mascote é palco, não enfeite** (modelo Finch). O Nino ancora a Home com estado
   sempre visível, ocupa todo estado vazio, acompanha toda espera e reage a todo cuidado
   confirmado. Voz em 1ª pessoa, sempre **sobre o pet real** ("O Thor tomou o remédio! Eu
   vi!") — afeto triangulado que nem Duolingo nem Finch têm.
3. **Celebração em camadas** (modelo Duolingo, coração Finch): micro-bounce + haptic na
   dose diária → tela cheia com confete + card compartilhável nos milestones (carteira
   completa, 30 dias de cuidado). Celebração grande é também **hook de aquisição** — todo
   milestone gera share.
4. **Glass é material de camada flutuante, nunca identidade.** Tab bar (já grátis via
   NativeTabs), painel de ações do reveal, sheets nativos e headers. Núcleo emocional
   (mascote, cards de vínculo, cards de saúde) = sempre quente/opaco. Uma inconsistência
   shipped a corrigir (§4, NinoBondCard resting).
5. **Anti-punição é regra de design, não só de copy.** O Nino nunca sofre por causa do
   tutor; a versão permitida de urgência é **preocupação direcionada ao pet** (estado
   `concerned` proposto na §3.2). Nenhum widget/notificação/estado pode reencenar o "sad
   Duo".

---

## 1. Fundamentos — o que já é lei (e como auditar)

- **Cores só de `tokens.js`.** Paleta e forma já batem 1:1 com a spec. Todo hex novo em
  proposta de design vem acompanhado do token proposto (padrão seguido na direção da #229:
  `sage-ink #587352`, `primary-gradient-start #F3B083`). Nota de processo: o hex do
  protótipo pro sage-ink (`#5E7A57`) reprovou AA sobre `mint-soft` por um triz (4.17:1) e
  foi escurecido ~6% no mesmo matiz pelo review do #244 (4.60:1 ✅) — protótipo dá o matiz,
  o contraste medido dá o valor final.
- **Tipografia pela regra do peso:** Quicksand em tudo que é bold/ênfase, Nunito no corpo —
  resolvida automaticamente em `Text.tsx`. Escala fechada 28/22/17/15/12.
- **Forma:** cards 22px + `borderCurve: continuous` (squircle), botões pill. Um radius, um
  acento + tints — o checklist "app limpo" (nota `ref-como-desenhar-apps-lim`) passa nos
  tokens; falha hoje no **uso** (laranja repetido em botões que não são o CTA da tela).
- **iOS nativo máximo:** NativeTabs (shipped, #234), formSheet nativo (shipped, #236),
  headers/large title do Stack, SF Symbols. O caminho barato pro premium é deixar o
  UIKit renderizar (doc `native-ios-liquid-glass.md` §1).
- **Espera nunca é spinner:** skeleton/shimmer com mensagens rotativas (shipped no chat;
  padrão obrigatório na geração do cartoon).
- **Haptics só em mudança de estado/decisão** (confirmar dose, milestone) — nunca
  navegação/scroll.
- **Estado vazio come o botão solto** (regra nova, 2026-07-21): enquanto a lista está
  vazia, o botão "Adicionar X" solto da tela **some** e quem convida é o CTA do
  `EmptyState` — senão a tela vazia mostra duas pílulas laranja pedindo a mesma coisa,
  furando a regra de 1 CTA. Telas com formulário permanente (Curva de peso) não têm nem
  botão solto nem CTA no empty: a ação já está visível. *Regra proposta pela **Mel** na
  implementação da #230 (PR #266) — a spec 03 não tinha previsto o conflito; adotada como
  lei do pack e incorporada à spec.*
- **O que não está no critério de aceite, não existe** (doutrina de spec, 2026-07-21 —
  nasceu de três reincidências: #260, #267, #266): toda cerca escrita em prosa ("zero IA",
  "nunca vira X") e todo detalhe visual que importa ganham um bullet **observável** no §
  Critérios de aceite da spec. O que ficou só no corpo do texto — silhueta-guia do focinho,
  o *rise* da entrada do empty — simplesmente não foi construído, e nenhum review pegou,
  porque não havia o que marcar.
- **Critério perceptual mede objetivo, com valores de referência; número seco é pra
  critério mecânico** (refino da doutrina acima, 2026-07-21 — achado do Sherlock no #266):
  "alpha 0.28–0.35 nos dois tints" parecia observável e era só aritmética: matizes de
  luminância/saturação diferentes **não pesam igual no mesmo alpha**, e o número único
  passou a contradizer outra spec vigente e a implementação certa. O critério passa a ser
  "peso visual equivalente, conferido no screenshot", com referências por token
  (peach ~0.32 · mint ~0.22). Vale pra cor, contraste, ritmo e motion; onde o alvo é
  mecânico (tamanho mínimo do cutout, escala de fonte, alvo de toque), número seco continua
  sendo a ferramenta certa.
- **O critério evita o errado; a REFERÊNCIA exige o bom** (2026-07-21 — nasceu da crítica do
  Paulo ao devolver #266 e #280 no gate: *"tá muito simples, eu quero um design realmente
  aconchegante e bonito, e não simples, fugindo do óbvio"*). Toda spec de tela passa a carregar,
  além dos critérios observáveis, uma **referência de acabamento**: uma tela real, nomeada e
  linkada, ao lado da qual o resultado tem que aguentar ficar. **Por que essa lei existe:** as
  outras seis tornam a spec mais conferível, e nenhuma a torna mais bonita — beleza é
  exatamente o que não sobrevive à tradução para critério. Escrevi "disco circular radial
  `peach-highlight`→`brand-peach`" porque era perfeitamente mensurável, e recebi de volta,
  com fidelidade de ΔE 0.23, um círculo. **Círculo é a forma que a gente escolhe quando está
  redigindo um critério, não quando está desenhando uma imagem.** Critério é piso, referência
  é alvo; sem ela, "não está errado" vira sinônimo de "está pronto".
  **Governança (ratificada pelo Maestro, 2026-07-21):** (a) toda spec de tela **deve** linkar
  sua referência de acabamento — spec sem referência não está pronta para virar issue; (b) o
  review de conformidade passa a ter **duas** perguntas — *cumpre os critérios?* e ***aguenta
  ficar ao lado da referência?*** —, e a segunda vale também no gate do Maestro, antes do Paulo.
  **Dívida aberta e nomeada** (porque dívida não escrita não existe — doutrina desta mesma
  seção): têm referência as specs **01**, **03** e **06**. Ainda **não têm**: 02, 05, 07, 08,
  09, 10, 11, 12. Cada uma ganha a sua **antes de virar issue de build**, não antes disso — o
  custo de escolher referência é de pesquisa por tela, e escolher cedo demais é escolher no
  vácuo.
- **Ou o sujeito rompe a moldura, ou a moldura vira palco** (regra de desenho, 2026-07-21,
  mesma origem — enunciado corrigido pela pesquisa de fundamento): o que está banido **não é
  conter o personagem**, é a **moldura chapada e neutra** — o disco atual. Duas saídas válidas:
  (a) **romper** — uma orelha, um focinho ou uma pata cruzando a borda cria profundidade; ou
  (b) **virar palco** — a forma deixa de ser fundo e passa a ser lugar, com luz, chão e camadas
  (o Tolan contém o mascote num card e funciona, porque o card é cena, não recorte). O que não
  vale é a terceira via, que é onde estávamos: forma fechada, chapada, sem luz nem profundidade.
  Corolário: quando o problema é "a ilustração flutua sem chão", a resposta é **sombra de
  contato quente**, não um disco (ver `direction-aconchego-v2.md` §3.2; no #280 o disco chegou
  a *piorar* o recorte, emoldurando a base chapada do cutout em vez de escondê-la).
  **Em momento de celebração, a moldura sai** — 5 de 6 apps de referência abandonam qualquer
  contêiner no pico (Duolingo, Opal, Yazio, Fabulous, Nibble). E **confete não é padrão**: virou
  ruído de categoria; usar só quando a celebração for rara o bastante para merecer.
- **Matéria e sombra no CONTEÚDO; chrome fica nativo** (fronteira de escopo, 2026-07-21 —
  pesquisa de fundamento sobre a HIG do iOS 26): grão, gradiente quente e sombra própria valem
  em **conteúdo** (fundo de palco, mascote, reveal, celebração). Em **chrome** (tab bar, nav
  bar, sheets, headers) **não se assa efeito nenhum** — a HIG do 26 pede explicitamente para não
  desenhar sombras próprias em cards/chrome, porque o sistema já renderiza profundidade
  nativamente, e o Liquid Glass levou correção pública de legibilidade duas vezes (toggle
  "Tinted" no 26.1, "Reduce Bright Effects" no 26.4 beta). Todo efeito de matéria respeita
  **Reduce Transparency** e **Increase Contrast**.
- **A lei generaliza, a enumeração não — lei para cobertura, enumeração para conferibilidade**
  (2026-07-21, contraponto necessário de "número constrói, prosa evapora"): aquela lei empurra
  para listas de peças, e lista tem borda. Emendei a spec 01 §6 escrevendo "some o disco, o glow
  e o bloco de rating" — três itens, e faltou o título, que ainda não existia no build quando
  escrevi. Resultado na tela: **"Tcharam! ✨" por cima de "Não consegui mostrar o cartoon agora"**
  — fanfarra sobre falha, mentira emocional, o oposto do ADR 0007. A regra que eu mesma tinha
  proposto (suporte some com o suportado) cobria o caso; a minha lista não. **Enuncia a regra e
  depois dá exemplos dela; quando divergirem, a lista é exemplo, nunca definição.** As duas leis
  juntas são o instrumento completo — sozinha, cada uma falha para o lado oposto.
  **Segunda aparição, e ela ensina o outro modo de falhar (achado do Sherlock, PR #286):** a
  lista pode furar não só por **faltar** item, mas por o item **deixar de existir**. A regra dos
  sparkles da spec 01 dizia "fora do **disco**", e a emenda Aconchego v2 matou o disco — a
  regra continuou escrita, gramaticalmente válida, cobrindo um objeto inexistente, enquanto o
  perigo real (superfície quente `peach-highlight` onde um ponto claro some) mudou de nome para
  *glow* e ficou **maior** do que era. **Enuncia contra o perigo, não contra o objeto** — objeto
  a gente deleta numa emenda de terça-feira, perigo não.
- **Elemento de suporte some com o suportado** (regra de desenho, 2026-07-21 — família do
  "estado vazio come o botão solto"): palco, moldura e halo existem para dar chão a alguém.
  Sem o alguém, não renderizam. Exemplar: no estado de falha do reveal (#280) o disco de
  palco continuava desenhado — 260pt de pêssego sólido ocupando o terço superior da tela,
  com a copy de erro embaixo. Vazio ele não é palco, é mancha; e a §6 da spec 01 justamente
  proibia "moldura vazia". **Exceção documentada:** o *loading* mantém o suporte, porque o
  shimmer ocupa o lugar do suportado — shimmer conta como alguém em cena.
- **"Manter como está" só preserva o que já passou pela régua VIGENTE** (doutrina de spec,
  2026-07-21 — a mais sutil da casa): quando a régua muda, o preservado **volta para a fila
  de inspeção**. Cerca de preservação nunca é mais forte que lei nova. Exemplar: a spec 01
  §2 diz do painel de share "MANTER como está" — escrevi isso pensando no *material* (glass
  + scrim, decisão já validada) e a frase virou **escudo de defeito**: o painel atravessou o
  redesenho inteiro do #280 carregando `reveal.share = "📤 Compartilhar"` ao lado de um
  `SFSymbol` de seta, ou seja, ícone **e** emoji no mesmo botão — exatamente a violação que
  o #266 tinha acabado de matar na captura, e que é regra **posterior** à spec 01. Ninguém
  inspecionou porque a spec mandava não mexer.
- **Evidência de review: onde mora e como se audita** (2026-07-21): *evidência mora no PR,
  referência mora no repo, trabalho mora no caminho estável*. Shot anexado (via
  `gh release upload qa-evidence <arquivo> --clobber` + link no comentário) quando o juízo é
  do **olho**; medição no texto quando o juízo é da **lente** — um screenshot mostra, um
  número prova. E antes de citar evidência hospedada, confere **tamanho e hash** contra o
  arquivo que você de fato julgou: arquivo canônico precisa estar íntegro, não só cheio.
  **Quando a tela muda, a evidência antiga não some — ganha sufixo de head**
  (`280-02-fail-state-PRE-FIX-9d72fc1.png`): num histórico de design o "antes" vale tanto
  quanto o "depois", e nome genérico apontando para uma tela que já não existe é pior que
  evidência nenhuma — daqui a um mês alguém abre o link e vê um defeito que nunca chegou a
  produção.
- **Quando o número e o olho discordam, confere o instrumento antes de mover o design**
  (2026-07-21, achado meu ao fechar o peso do blob no #266): medi os dois tints do
  `EmptyState` no screenshot e os instrumentos deram vereditos opostos — **ΔE76** deu
  10.33 (peach) × 7.88 (mint), 31% de desequilíbrio, e teria me feito prescrever mint 0.28;
  **ΔE2000** deu 8.30 × 8.56, 3%, e aprova. O ΔE76 superestima croma e hue exatamente onde
  os dois casos divergem (peach se afasta do papel no eixo `b*`, mint no `a*`); o ΔE2000
  corrige com os pesos `S_C`/`S_H`. O olho concordou com o ΔE2000. **Para medir peso visual
  de cor no Nino: ΔE2000, nunca ΔE76.** A lei geral é maior que a métrica: uma medição que
  contradiz a percepção é hipótese sobre o instrumento, não veredito sobre a tela.
  *(Doutrina com cicatriz: eu quase mandei mudar o código com base no número errado.)*
- **Critério de token é onde ele APARECE, nunca onde ele é declarado** (2026-07-21, achado
  na conformidade do #280 — terceira aparição da família "prosa não é critério", agora na
  forma mais pura): a spec 01 pediu que `paper-warm` e `peach-highlight` fossem
  *adicionados a `tokens.js`*. Foram — e `paper-warm` está lá até hoje com um comentário que
  descreve um gradiente festivo que **não existe em nenhuma tela**. O critério cobrava a
  declaração e a declaração foi entregue; o desenho, não. Todo critério de token nomeia a
  superfície: "o fundo do reveal usa `background`→`paper-warm`", jamais "o token existe".
- **Bloco de anatomia: ou vira critério linha a linha, ou leva rótulo NÃO-NORMATIVO**
  (2026-07-21, mesma origem): o experimento spec→build do #280 foi limpo o bastante para
  virar régua — **tudo que a spec deu como número ou frase observável foi construído com
  fidelidade alta** (glow, tamanhos, contagem de partículas, stagger, gating do confete,
  copy de erro palavra por palavra); **nada que vivia só no bloco ASCII de anatomia foi
  construído** (gradiente de fundo, título "Tcharam! ✨", subtítulo, texto-botão "Refazer
  foto", CTA full-width com gradiente). O desenho ASCII lê como ilustração do resultado, não
  como lista de requisitos — e é uma leitura razoável. **Número constrói, prosa evapora.**
  **Refino honesto (achado do Sherlock ao revisar esta própria lei, PR #281):** o corte não foi
  perfeito — a tabela do §3 pedia `withSpring damping ~14`, que é número, e o build entregou
  `withTiming`. Nenhum review pegou, inclusive o meu. A diferença entre os números que
  construíram e esse é **o que o número descreve**: `1.08 de overshoot`, `8 partículas`,
  `stagger 100–200ms` são **resultado observável** — dá para ver na tela e conferir no shot ou
  no vídeo. `damping ~14` é **técnica**: ninguém consegue olhar uma tela e dizer se aquilo é
  spring ou timing, então o critério não tem como ser cobrado e a substituição passa silenciosa.
  **Enuncia a curva, não a API** — e quando a técnica *precisar* ser prescrita (aconteceu no
  reveal: o haptic tem que cair no pico, e só uma animação determinística tem pico agendável),
  a spec diz **por que** a técnica é requisito, senão ela evapora como prosa disfarçada de
  número.
- **Toda tela do funil tem um anfitrião** (regra de composição, 2026-07-22 — nasceu da
  reprovação dos três gates visuais; doc completo em `addendum-mascote-guia.md`): **se a tela
  pede, explica, espera ou lamenta, o Nino está nela — e fala.** Ele endereça, não decora: diz a
  frase que a tela precisa dizer, e onde não há o que dizer, não aparece. Onde o pet do usuário
  é protagonista, o Nino diminui e vira coadjuvante (reveal: peek de 72pt, sem balão) — dois
  protagonistas competindo é o erro do disco outra vez. **Diagnóstico que gerou a lei:** a
  Aconchego v2 consertou a matéria (luz, moldura, forma) e o Paulo devolveu de novo, porque
  **desenhamos o cenário e esquecemos o ator** — um app de companheiro cujo mascote não aparece
  onde o usuário precisa ser guiado não é "simples", é de ninguém. Fecha o tripé com as duas
  anteriores: *o critério evita o errado · a referência exige o bom · o anfitrião faz a tela ser
  de alguém.*
- **O rosto é proporcional à consequência** (corolário da anterior, 2026-07-22 — correção do
  **Pesquisador** a uma lei minha que durou uma hora): eu tinha escrito *"não existe estado de
  erro sem rosto"*, e a evidência (Duolingo, 40+ telas) mostra o contrário. A fronteira não é
  "houve erro", é **reversibilidade**: *desfaz-se com o próximo toque, na mesma tela, sem perder
  nada?* **Sim → banner colorido, zero mascote. Não → tela dedicada, com rosto.** Um mascote de
  160pt reagindo a campo inválido é desproporcional à falha, e **dramatizar falha pequena
  contraria o ADR 0007 pelo mesmo motivo que puni-la contraria**. Lição de método: a lei que eu
  ia publicar produziria fadiga de reação do personagem, e o que a matou foi pesquisa de
  evidência, não argumento.
- **"Muito espaço vazio" tem número** (régua de densidade, 2026-07-22 —
  `addendum-mascote-guia.md` §6, instrumento em `docs/design/tools/density-check.py`): quatro
  métricas medidas no shot — **ocupação ≥25% · maior vão interno ≤12% · cauda ≤18% · topo
  ≤12%**. Nasceu de o Paulo dizer "muito vazio" três vezes e eu não ter como responder senão com
  gosto. **O achado que justifica quatro métricas e não uma:** a confirmação de foto tinha 46% de
  ocupação — número saudável — e lia como vazia, porque um terço dela era um buraco contínuo no
  meio; **ocupação total não captura buraco.** Telas de *beat* (celebração/transição) podem
  exceder o vão até 25%, **desde que declaradas beat na spec antes do build** — reivindicar beat
  no gate para escapar da régua é escolher a régua pelo resultado, que é o defeito que a régua
  existe para impedir.
- **A copy nasce sob regra, senão o travessão entra pela porta da frente** (voz, 2026-07-22 —
  `copy-voice-pt-br.md`, alimenta a #298): o Paulo apontou "tá muito AI teller, com os
  travessões", e as duas frases piores do app **estavam dentro de specs minhas, cobradas por
  critério de aceite palavra por palavra**. Não vazou: foi especificado. Proibições verificáveis
  (travessão retórico, interjeição solta, hedging, over-apologizing, par de adjetivos, culpa no
  usuário), limites de tamanho e tom por contexto. **Trava mecânica:** `grep -n '[—–]'` em
  `resources.ts` que retorne linha de frase é reprovação — cobertura estreita, garantia
  permanente.

- **Design system por COLHEITA — o padrão vira componente depois de passar, nunca antes**
  (2026-07-22, aprovada pelo Paulo): quando um padrão composto passa no **gate visual dele pela
  segunda vez**, ele é **canonizado** — spec curta de componente (anatomia, props/variantes,
  réguas aplicáveis, quando usar e **quando não usar**) em `docs/design/components/`, a Mel extrai
  para `components/ui`, e daí em diante **toda tela consome; reimplementar inline vira CHANGES no
  review**. Não se desenha o sistema antes: o DS é o resíduo do que sobreviveu ao olho, não uma
  biblioteca especulativa. Quatro cercas, porque a regra é boa e o modo de estragá-la é previsível:
  1. **Colher não é inventar.** Um componente precisa ser inequívoco, e escrever a spec sempre
     revela lacunas que o gate não olhou. Toda decisão tomada *na hora de escrever* entra marcada
     como **decisão nova**, separada do que foi aprovado, e ainda deve um gate. Sem essa separação,
     "o Paulo aprovou" vira canal de lavagem para desenho que ninguém aprovou.
  2. **A verdade muda de casa, não ganha uma segunda.** Se o contrato já existe em outro doc, a
     spec de componente **move** o texto normativo e deixa ponteiro. Duas casas = duas verdades, e
     já perdi um ciclo com isso (spec 01 matou o disco no §2/§4 e o deixou vivo no §3/§6/§7).
  3. **A colheita começa por auditoria de deriva**, não pela redação: compara-se o **componente
     construído** com o contrato escrito antes de canonizar qualquer um dos dois. Canonizar o doc
     sem olhar o código publica uma ficção — no `NinoGuide` a auditoria achou 3 derivas e um
     parágrafo do doc atrasado em relação ao código.
  4. **O componente carrega as réguas que a tela herdaria.** Onde uma régua pode ser satisfeita
     **por construção**, o componente a satisfaz e a spec registra a folga medida. É isso que faz
     "consome, não reimplementa" ser mais que burocracia: consumir faz a tela passar de graça numa
     régua que, inline, ela teria de reconquistar — e falhar em silêncio.

  **Efeito colateral obrigatório:** a spec de colheita traz o **censo de adoção** (quem já deveria
  estar consumindo e não está), com veredito por ocorrência. Regra que nasce com violações não
  declaradas nasce sem dentes — dívida não escrita não existe, doutrina desta mesma seção.

- **Checklist de polish por tela** (nota `ref-cheatsheet-de-polish`): onboarding sem
  fricção · motion só no que explica · empty state nunca vazio · haptics físicos · uma
  família de ícone (SF Symbols; filled = selecionado) · percepção de velocidade · copy
  humana. Vira critério de review visual de toda spec desta fila.

---

## 2. Gap analysis tela-a-tela — atual (build 7+) vs. visão

Base: gap analysis da Lupa no #223 + issues da Fase 3 + tour de screenshots build 7+
(pedido para este pack). Severidade: 🔴 estrutural · 🟡 composição · 🟢 detalhe.

### Resolvido desde o #223 (não é mais gap)
- ✅ Tab bar inferior (achado 🔴 nº1) → NativeTabs shipped (#234), glass grátis no iOS 26+.
- ✅ Fontes Quicksand/Nunito + assets reais do mascote (3 expressões) → #223/#225.
- ✅ Card do Nino com tom verde (gradient `mint-glow-*`) quando feliz/celebrando → #227.
- ✅ Sheets nativos formSheet → #236.

### Gaps de sistema (cruzam telas — tratar como padrão, não por tela)
| # | Gap | Direção |
|---|---|---|
| S1 | **Hierarquia de botão**: laranja `primary` repetido em navegação secundária (pior no Perfil) | 1 CTA laranja por tela, máximo. Navegação = outline/branco; confirmação de saúde = teal `confirm` (cor semântica que hoje não aparece em lugar nenhum do app) |
| S2 | **Estados vazios**: 4+ telas (vacina/medicação/peso/dieta) com caixa + "Nenhum registro ainda." | UM componente `EmptyState` reutilizável: mascote contextual + blob + copy em 1ª pessoa do Nino + 1 CTA. Spec na fila (§5.3) |
| S3 | **Datas cruas ISO** (Perfil, Peso) | Formatador único já existe — aplicar em toda superfície nova; item de QA visual |
| S4 | **Tint da tab ativa** = azul iOS default (#239) | Tint = `primary #ED9C68` (token de ação; o protótipo usa `#F2A57B`, mas não criar token novo para isso — primary é o acento canônico de "ativo") |
| S5 | **Header nativo** sobrepõe conteúdo em várias telas (#195) | Bug de composição Stack×NativeTabs — pré-requisito de qualquer spec de tela com header |
| S6 | **Back button com label cru "(tabs)"** em toda tela empurrada a partir das tabs (tour build 7+) | `headerBackTitle` explícito (ou vazio) no Stack — quebra a ilusão nativa inteira com uma palavra |
| S7 | **Contêiner duplo no hub Saúde**: pill outline DENTRO de card branco, 5x, sem ícone nem status | Achatar: um card por seção com ícone-tile colorido + status à direita ("2 vacinas · em dia" em menta) — vira dashboard, não menu |

### Por tela
Confirmado por tour de screenshots build 7+ (Lupa, 2026-07-20, iPhone 17 Pro/iOS 26.5, pet
"Mel"). Prints-chave copiados em `.context/tour-build7/`.

| Tela | Estado atual (build 7+, observado) | Gap principal vs. protótipo | Issue |
|---|---|---|---|
| **Hoje (Daily Digest)** | Mascote real GRANDE no topo (o palco já nasceu!) + card de vínculo verde shipped. Mas: sem saudação por nome/hora, e com tudo em dia a tela fica ~2/3 vazia; plural quebrado ("1 cuidados") | Completar o palco: saudação ("Boa noite, Carol"), estado do Nino legendado, conteúdo de "tudo em dia" (curiosidade pet-cêntrica do dia, próximo lembrete), card de aniversário costurado, rodapé anti-punição | pós-#227 (polish) |
| **Reveal do cartoon** ⭐ | Fade+scale simples; **imagem não renderizou no stub da Lupa** (validar com geração real ANTES do polish) | Momento "uau" sem festa: falta pop-in, confete, sparkles, glow colorido na moldura. É a tela mais importante do funil (hook >25% share) | #231 |
| **Onboarding/Abertura** | Morph de escala, sem decoração de fundo | Blobs ambiente (verde/menta, blur) + floatY do mascote + microcopy de confiança ("Grátis e sem cadastro · leva menos de 30s") | #230 |
| **Captura** | Círculo `border-primary`, dica abaixo da câmera, shutter pill com texto | Moldura squircle tracejada pêssego + dica flutuante em painel glass SOBRE a câmera (caso canônico: controle sobre mídia) + shutter círculo branco clássico | #230 |
| **Perfil do pet** | Confirmado no tour: lista de menu, 3 pílulas laranja (uma exibindo a chave crua `petProfile.healthExport`), data ISO `2023-03-15`, e **nenhuma foto/cartoon do pet na tela** — o "documento" prometido pela subtitle não existe visualmente | Virar **cartão de identidade ilustrado** (RG): header gradiente pêssego + blobs, avatar circular borda branca, stats 3 colunas, selo "feito com Nino". A tela mais distante da visão | #228 |
| **Dr. Pet chat** | Persona "Dr. Mel" ✓; avatar do pet minúsculo/ilegível (#226); disclaimer branco colado no topo (overlap #195 visível); chat vazio e frio (1 bolha branca + 2/3 de tela nua); botão "Enviar" pêssego-claro com contraste suspeito | Bolhas assimétricas + gradiente + disclaimer verde-sálvia (direção já entregue à Mel 2026-07-20); avatar de jaleco no header + fundo acolhedor na spec §5.7 | #229 (em curso) · chips #243 |
| **Saúde (hub + subseções)** | Hub = 5 pills outline dentro de cards brancos (S7), sem ícone/status; subseções com empty state genérico ("Nenhum registro ainda." + CTA laranja full-width) | Hub vira dashboard com status semântico; empty states com mascote (S2); menta/teal = "em dia", nunca laranja para confirmação | #230 (padrão) |
| **Confirmar dose** | formSheet nativo (#236) | Tela de celebração pós-confirmação em camadas (§3.4): hoje falta o momento "Boa! O Thor agradece 💚" com o Nino comemorando | spec §5.2 |
| **Paywall** | Hierarquia de cor correta (a melhor do app) | Zero marca/mascote — tela de conversão merece o preview do companheiro (arquétipos pré-gerados, custo zero) | spec §5.5 |
| **Aniversário/RG cards** | RG existe; QR decorativo falso (#199) | Costura: banner na Hoje → card de festa (protótipo s6) | backlog M12 |

*(Cobertura do tour: Hoje, Saúde + 5 subseções, Dr. Pet, Perfil e form de medicação —
12 prints em `.context/tour-build7/`. A perna onboarding/captura/reveal/paywall ficou
pendente — a Lupa pausou o tour para o QA do PR #244 (#229) — e essas linhas se apoiam na
análise #223 dela + issues #230/#231; atualizo se o tour restante contradisser algo.)*

---

## 3. Mapa do mascote — onde o Nino aparece, reage, celebra e evolui

Fundamento: teardown Duolingo×Finch (`docs/research/mascot-teardown-duolingo-finch.md`) +
refs visuais `.context/mobbin/`. Síntese da direção: **estrutura do Finch** (mascote =
palco, tom nunca-punir), **momentos do Duolingo** (pós-ação em camadas, share de
milestone), **voz própria do Nino** (1ª pessoa, sobre o pet real — afeto triangulado).

### 3.1 Princípios
1. O Nino **nunca é decoração aleatória**: toda aparição tem função (informar estado,
   acolher vazio, preencher espera, celebrar cuidado).
2. Voz em **1ª pessoa**, sempre **pet-cêntrica**: "O Thor tomou o remédio! Eu vi! 🎉" —
   nunca "Você completou uma tarefa" (2ª pessoa burocrática), nunca "Estou triste porque
   você sumiu" (culpa, proibido por ADR).
3. **Urgência sem culpa**: a única forma permitida de "pressão" é o Nino **preocupado com
   o pet** ("A dose do Thor está esperando 💊"), nunca decepcionado com o tutor.
4. **Presença ≠ intensidade**: presença é constante (palco), celebração é rara e
   proporcional ao marco — se tudo comemora, nada comemora.

### 3.2 Inventário de estados do mascote
| Estado | Status | Gatilho | Onde aparece |
|---|---|---|---|
| `resting` | ✅ shipped | Sem cuidado registrado hoje | NinoBondCard, empty states |
| `happy` | ✅ shipped | Cuidado em dia | NinoBondCard (gradient verde) |
| `celebrating` | ✅ shipped | Cuidado recém-confirmado | NinoBondCard, overlay pós-dose |
| `paused` | ✅ shipped (lógica) | Evolução pausada | NinoBondCard |
| `concerned` 🆕 | **proposto V1** | Pendência médica objetiva (dose atrasada, vacina vencendo) | NinoBondCard, notificação. Preocupado COM o pet (olhar de lado, patinha no queixo) — NUNCA triste com o tutor |
| `sleeping` 🆕 | proposto V1.1 | Noite (fora da janela de lembretes) | NinoBondCard — presença viva sem cobrar nada |
| `working` | parcial (copy do skeleton) | Geração do cartoon em curso | Tela de espera — mascote + mensagens rotativas ("escolhendo os melhores pincéis ✨"), padrão Duolingo-loading |
| `away/explorando` | V2 (mecânica de aventura Finch) | Energia de cuidado cheia | Home — ausência vira narrativa |

Assets: mini-set grátis = 3 expressões do pet do tutor (canon `monetization.md`); os
estados acima do mini-set usam o **arquétipo** (Nenis/Timtim/Bubu) até o set completo
pós-assinatura. Explorações de pose → pedir geração ao Pesquisador (Nano Banana Pro),
salvar em `.context/design-gen/`.

### 3.3 Mapa por tela
| Tela | Presença do Nino | Reage a | Celebra |
|---|---|---|---|
| **Hoje** | 🔴 âncora — card de vínculo no topo, estado sempre visível (palco Finch) | Estado muda com cuidado do dia; balão de fala em 1ª pessoa nas visitas de retorno | Micro-bounce ao completar item da lista |
| **Confirmar dose** | Ausente no sheet (foco na decisão) | — | 🔴 overlay pós-confirmação: Nino `celebrating` + haptic Success + copy pet-cêntrica; confete SÓ em milestone (§3.4) |
| **Saúde (hub)** | Só em empty states | — | Selo "em dia" (menta) é a celebração passiva |
| **Vacina/Medicação/Peso/Dieta** | EmptyState com mascote contextual + copy 1ª pessoa ("Ainda não conheço as vacinas do Thor 💉") | — | Item registrado → micro-feedback |
| **Dr. Pet** | Avatar de jaleco no header (persona; skin `x1-drpet` é o 1º "outfit") | Typing shimmer é o "Dr. Pet pensando" | — (tom clínico-gentil, sem festa) |
| **Onboarding/Abertura** | 🔴 protagonista — acenando, floatY, apresenta o presente | — | — |
| **Captura** | Silhueta-guia na moldura ("Encaixe o focinho aqui 🐾") | — | — |
| **Gerando** | 🔴 `working` + mensagens rotativas | — | — |
| **Reveal** | O CARTOON é o protagonista; Nino não compete | — | 🔴 a tela É a celebração: pop-in + confete + sparkles + glow |
| **Perfil (RG)** | Cartoon como foto do documento; selo "feito com Nino" | — | Card de aniversário (confete + festa, protótipo s6) |
| **Paywall** | Preview dos arquétipos em estados/cenas (GIFs pré-gerados, custo zero) — "venda o sonho" | — | — |
| **Notificações** | 1ª pessoa do Nino, fato pet-cêntrico ("O Thor tem dose às 18h 💊") | — | Milestone push com card compartilhável |
| **Nino Evolution (tela)** | Palco dedicado: estágio atual + quest visível ("7 dias de cuidado completo 3/7") | Cada cuidado move a barra | Evolução de estágio = tela cheia + escolha-recompensa (padrão Finch toddler) |

### 3.4 Celebração em camadas (régua)
| Camada | Gatilho | Forma | Share? |
|---|---|---|---|
| Micro (diário) | Dose confirmada, peso registrado | Bounce do Nino + haptic leve + copy 1 linha | Não |
| Média (semanal) | 7 dias de cuidado completo, tratamento concluído | Overlay com Nino `celebrating` + confete curto + haptic Success | Opcional |
| Milestone (rara) | Carteira completa, 30 dias, evolução de estágio, aniversário | Tela cheia: confete + card compartilhável + (som lúdico com pista visual) | 🔴 SIM — hook de aquisição |

### 3.5 Evolução
- Estágios à la Finch com gatilho = **dias de cuidado real completo** (não streaks de
  abertura de app — cuidado, não engajamento).
- Quest de evolução **sempre visível** na tela do Nino ("Evolui o Nino: 7 dias de cuidado
  completo — 3/7"), nunca escondida em settings.
- **Duas moedas, nunca misturar**: progresso (cuidado→evolução) ≠ cosmético (Fantasias).
  Saúde é grátis por canon; Fantasia é a alavanca pro/sazonal. Guarda-roupa com silhuetas
  travadas (ref Finch) é o padrão de merchandising gentil.
- Falha/ausência: **nada acontece** (piso Finch). Evolução pausa (`paused`, já shipped),
  nunca regride. Na volta: "Que bom te ver! O Thor sentiu saudade 🧡".

### 3.6 Anti-padrões (proibidos — ADR anti-punição)
- ❌ Mascote triste/chorando/derretendo por inatividade do tutor (sad Duo).
- ❌ Streak quebrado com X vermelho, contadores zerados em vermelho, "você perdeu".
- ❌ Guilt-trip em notificação ("essas notificações não estão funcionando…").
- ❌ Mascote punido visivelmente (fome, sujeira, doença do MASCOTE) — Tamagotchi dark.
- ✅ Versão permitida: `concerned` direcionado ao pet + fato objetivo + 1 ação.

---

## 4. Mapa Liquid Glass por tela

Regra-mãe (doc aprovado pelo Paulo 19/07 + nota canvas): **glass é material de camada
flutuante sobre conteúdo** — tab bar, controles sobre mídia, sheets, headers. Porta única:
`<FloatingSurface>`. Núcleo emocional e conteúdo = sempre opaco. Android = sólido sempre.

| Tela / superfície | Glass | Opaco | Porquê |
|---|---|---|---|
| **Tab bar** | ✅ nativo (NativeTabs, grátis) | — | Camada flutuante canônica do iOS 26 |
| **Reveal — painel share/save** | ✅ GlassView `regular` + tintColor morno + scrim sob labels | O cartoon e o fundo | Controle sobre mídia (caso canônico); `clear` proibido sobre pelagem |
| **Sheets (dose, registro rápido)** | ✅ material do sistema (formSheet) — SEM GlassView dentro | Conteúdo do sheet | O sheet já traz o material; duplicar vidro é ruído |
| **Headers/searchBar** (histórico, carteira — M2) | ✅ nativo do Stack | — | De graça e consistente com o sistema |
| **Captura — painel da dica** | ✅ blur leve sobre a câmera (protótipo s2) | — | Controle sobre mídia ao vivo |
| **NinoBondCard / cards de vínculo** | ❌ | ✅ sempre — gradient `mint-glow-*` ou card sólido | Núcleo emocional é quente/opaco. ⚠️ **Gap shipped:** o estado `resting` hoje renderiza via `FloatingSurface` (glass) — corrigir para superfície sólida (card branco + sombra suave). Glass no card do mascote contradiz a diretriz aprovada |
| **Cards de saúde (vacina, dose, peso)** | ❌ | ✅ sólido nos tokens + borderCurve | São conteúdo, não chrome |
| **Bolhas do chat Dr. Pet** | ❌ | ✅ (gradiente sólido no usuário) | Conteúdo; cerca já dada na direção da #229 |
| **Paywall** | ❌ | ✅ | Conversão server-driven (RevenueCat) + clareza |
| **Empty states / ilustrações** | ❌ | ✅ | Emocional |
| **Onboarding** | ❌ (blobs são gradientes opacos com blur de forma, não material glass) | ✅ | Primeiro contato = calor máximo |

Gotchas de engenharia (repetidos aqui porque toda spec da §5 os herda): nunca `opacity-*`
em GlassView ou pai · cor só via `tintColor` · borderRadius único + fallback style sempre ·
nada de glass em item de lista · remontar com `key` na troca de tema.

---

## 5. Fila priorizada de specs por tela (meus próximos entregáveis)

Ordem = valor de funil (hook primeiro) × momentum do board (não bloquear builders).

1. **Reveal + celebração do hook** (alimenta #231) — a tela do "uau"; inclui a régua de
   confete/sparkles/glow, o painel glass de ações e o pós-reveal (rating no pico, share).
   *Pré-condição: validar imagem real renderizando (P0 se confirmar bug).*
2. **Confirmação de dose + celebração em camadas** (§3.4) — o coração da retenção; sheet
   nativo + overlay pós-confirmação + haptics + copy pet-cêntrica.
3. **Padrão EmptyState único** (alimenta #230) — componente + as 4 variantes de copy do
   Nino (vacina/medicação/peso/dieta); mata o gap S2 de uma vez.
4. **Perfil-cartão (RG)** (alimenta #228) — anatomia do cartão, hierarquia de botão da
   tela, costura com aniversário.
5. **Paywall com alma** — preview dos arquétipos (custo zero), honesto, anual-first.
6. **Onboarding/Captura** (alimenta #230) — blobs, moldura, shutter, microcopy de
   confiança.
7. **Dr. Pet tela completa** — além do escopo da #229: avatar de jaleco no header, fundo
   verde-pálido (avaliar token `paper-mint`), chips (#243), estados de erro gentis.
8. **Mapa de estados do mascote v2** — specs do `concerned`/`sleeping` + notificações em
   1ª pessoa + settings de intensidade (à la Duolingo).
9. **Dark mode pass** — o protótipo já mostra a Home dark; auditar tokens `night` e o
   gotcha de remount do glass.

---

## 6. Pendências e pedidos (para o Maestro)

1. ~~ADR 0007 (anti-punição) não existe como arquivo~~ **Resolvido neste PR**: formalizado
   em `docs/adr/0007-anti-punicao-recalibrada.md` (tom gentil sempre · saliência médica
   pet-cêntrica sem teto · apelo emocional honesto liberado), a pedido do Maestro
   (2026-07-20). O §3.6 deste pack é a versão operacional por tela.
2. **#239 (tint da tab):** direção = `primary #ED9C68`, sem token novo.
3. **#231:** manter a cerca da issue — validar a imagem real ANTES de investir em festa.
4. **Teardown do Pesquisador** está untracked no working tree dele
   (`docs/research/mascot-teardown-duolingo-finch.md`) — versionar (o PR deste pack não o
   inclui; é do contexto de research dele).
5. **NinoBondCard resting em glass** (§4) — issue pequena de correção quando conveniente;
   não bloqueia nada da Fase 3.
6. **Bugs funcionais avistados no tour** (para triagem da Lupa, não são design): plural
   quebrado "Marco de vínculo: 1 cuidados" (i18n plural); campo Horários aceitou/exibiu
   "08:0008:00" no form de medicação; back label "(tabs)" (S6 — este é design-adjacente e
   entra em qualquer spec com Stack).

---

## 7. Referências
- Spec visual: `docs/design/prototypes/aconchego-morno-v2-final.html` (usar esta; v1 é histórico)
- Engenharia glass/nativo: `docs/design/native-ios-liquid-glass.md` + nota canvas `design-liquid-glass-nino-g`
- Teardown mascote: `docs/research/mascot-teardown-duolingo-finch.md` (Pesquisador, 2026-07-20)
- Refs visuais: `.context/mobbin/README.md` (11 telas Duolingo/Finch com análise)
- Produto: `docs/research/nino-v1-scope.md` · `docs/product/monetization.md` · `apps/mobile/CONTEXT.md`
- Princípios externos: notas canvas `ref-27-principios…` · `ref-como-desenhar-apps-lim` · `ref-cheatsheet-de-polish`

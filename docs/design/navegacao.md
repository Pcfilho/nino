# Gramática de navegação — a lei dos 4 baldes

> Frida (Design Director) · **decisão do Paulo no grill de navegação de 2026-07-22** · #372.
> **Esta é a régua.** As issues de implementação da leva (#373, #374, #377) dependem dela:
> sem lei escrita, cada builder classifica a própria tela — e foi exatamente isso que produziu
> a navegação que o Paulo sentiu na pele.

**Por que este doc existe e não uma seção no `CONTEXT.md`:** o `apps/mobile/CONTEXT.md` é mapa
curto de orientação, e uma gramática com tabela de rotas o afogaria — mas navegação é lei de
apresentação, então mora em `docs/design/` ao lado do pack e das specs, com o `CONTEXT.md`
apontando para cá. Antes disto, **o repo não tinha nenhum doc de navegação**: o `CONTEXT.md` não
menciona rota, tab, stack ou voltar, e a única decisão deliberada foi a #227 (tab bar nativa),
cujo escopo era a Home + o shell, não o grafo.

---

## 1. A causa técnica — a lei existe para corrigir isto

Sem ela, a regra parece burocracia. Com ela, é conserto. **Verificado no código:**

- Os três stacks por tab estão **vazios** — cada um contém só a própria raiz:
  `(tabs)/(health)/_layout.tsx`, `(tabs)/(dr-pet)/_layout.tsx` e
  `(tabs)/(pet-profile)/_layout.tsx` são todos `<Stack screenOptions={{ headerShown: false }} />`,
  e as pastas contêm apenas `health.tsx`, `dr-pet.tsx` e `pet-profile.tsx`.
- **Todas as telas de detalhe moram no Stack raiz**, irmãs das tabs: `/vaccinations`,
  `/medications`, `/weights`, `/diets`, `/medical-history`, `/pet-health-export`,
  `/nino-evolution`, `/pet-share`, `/settings`.
- O Stack raiz é `headerShown: false` global — `<Stack screenOptions={{ headerShown: false, … }}>` em `app/_layout.tsx`.

**A consequência, em uma frase:** tocar em "Vacinas" dentro da tab Saúde empurra uma rota do
Stack **raiz** por cima do shell inteiro — **a barra de tabs some**, o header global não existe
para devolver o botão voltar, e o contexto de origem desaparece.

**Medi os becos.** Cinco rotas de detalhe não têm **nenhuma afordância visível de volta** —
sem header (o raiz desliga) e sem botão próprio na tela: `/vaccinations`, `/medications`,
`/diets`, `/pet-health-export` e `/settings`. *(Escopo da contagem: rotas cuja tela não referencia
`router.back` nem qualquer navegação de saída. `/medications` tem uma navegação, mas é de **ida**
— um push para `/permission-warmup`. O grill contou três; conto cinco pelo critério acima.
Registro a diferença porque **número sem régua declarada é número sem régua**.)* O gesto de
swipe do iOS e o botão físico do Android ainda funcionam — o que se perde é a **afordância** e o
shell, e é isso que produz a sensação de estar perdido.

---

## 2. A lei — quatro baldes

**Toda tela cabe em exatamente um. A issue que cria a tela declara qual.**

| # | balde | o que é | como se comporta |
|---|---|---|---|
| 1 | **TAB** | destino permanente | são **quatro e só quatro**: Hoje · Saúde · Dr. Pet · Perfil. Tab nova exige decisão de produto. |
| 2 | **PUSH dentro da tab** | conteúdo mais fundo | **a barra de tabs continua visível**, o header nativo aparece, e voltar devolve ao contexto de origem |
| 3 | **SHEET** | tarefa com começo e fim | **fecha, não navega** — não empilha, não muda de contexto |
| 4 | **FULL-SCREEN sem tabs** | **só o funil** | onboarding, captura, reveal, casa anônima. **Sair é o ponto.** |

**O que cada balde promete ao usuário** — é isto que a classificação errada quebra:

- **Tab:** "você pode voltar aqui quando quiser, e vai estar onde deixou."
- **Push:** "você continua onde estava, só mais fundo" — por isso a barra **não pode sumir**.
- **Sheet:** "isto acaba" — por isso não empilha e não engole a tela de trás.
- **Full-screen:** "isto é um corredor com saída" — o único lugar onde perder o shell é correto.

### 2.1 Regras derivadas (do mesmo grill)

1. **O shell de tabs é área autenticada.** O anônimo vive no funil — onboarding, captura,
   reveal, casa anônima — **com salvar e compartilhar livres** (#340). O shell não é uma
   recompensa por criar conta; é o lugar onde os dados da conta moram.
2. **A aterrissagem pós-funil é a tab Hoje.** Quem termina o corredor chega no `daily-digest`,
   não numa tela de detalhe e não de volta ao início.
3. **`headerShown` é responsabilidade do `_layout`, nunca do componente de tela.** Header é
   propriedade da *posição* da tela no grafo — quem sabe a posição é o layout. Tela que liga o
   próprio header é tela que sabe onde está montada, e é assim que ela deixa de poder mudar de
   lugar.

---

## 3. O critério cobrável — quatro perguntas, nesta ordem

> **A lei da colheita de botões vale aqui:** regra que depende de bom senso é regra que vaza.
> Um reviewer aplica as quatro perguntas **em ordem**, e para na primeira que der "sim".
> Nenhuma delas pede julgamento de gosto: as três primeiras se respondem **olhando o código**.

1. **A tela é uma das quatro raízes declaradas em `(tabs)/_layout.tsx`?**
   → **balde 1 (TAB)**. *(Está no arquivo ou não está — zero interpretação. É a única pergunta
   puramente mecânica do conjunto, por isso vem primeiro: elimina uma classe inteira de erro
   antes de qualquer leitura de tela.)*
2. **A tela é alcançável sem sessão autenticada?**
   → **balde 4 (FULL-SCREEN)**. *(A rota exige auth? Se não exige, é funil.)*
3. **Existe uma ação que a encerra — depois da qual a tela não tem mais razão de existir**
   (confirmar dose, escolher formato, aceitar consent)?
   → **balde 3 (SHEET)**, *exceto formulário de cadastro (ver abaixo)*.
   > **O qualificador é a pergunta inteira, não um detalhe:** *depois da qual a tela não tem
   > mais razão de existir.* Uma tela que **gera** algo e depois **gerencia** o que gerou não
   > terminou — é balde 2. Exemplo real: `/pet-health-export` gera o link, mas também renova,
   > revoga, mostra o QR e compartilha o PDF; **a tela continua tendo o que fazer depois do
   > "pronto"**, então é PUSH, apesar de se chamar *export*. Se o nome da tela responde a
   > pergunta, a pergunta foi mal feita.
   > **Formulário de cadastro é PUSH, não sheet — decisão do Paulo em 26/07/2026 (#404, regra 1).**
   > Esta linha citava *"adicionar peso"* como exemplo de sheet, e era ela que fazia o canon mandar
   > o contrário da issue: quem seguisse a régua literalmente **tinha que** usar sheet, e a #404
   > pede rota própria. O critério que sobrou não é gosto — é **teclado**: um formulário precisa de
   > rodapé fixo, campos que rolam sob o teclado, seletor nativo de data e erro por campo, e num
   > sheet a detente briga com o teclado (o `formSheet` de `sign-in`/`sign-up` só cabe em `[0.75, 1]`
   > por isso). Além disso, "salvar" **não** encerra a tela como "escolher formato" encerra: o
   > cadastro continua editável, e a lista de onde ele veio é o lugar onde ele volta a ser mexido.
   > *Consequência mecânica:* as seis telas de formulário do #404 são **balde 2**, cada uma com rota
   > própria empurrada no stack da tab dona (§4).
4. **Sobrou.**
   → **balde 2 (PUSH dentro da tab de origem).**

> **O balde padrão é o 2, e isso é o coração da lei.** Hoje o padrão de fato é o Stack raiz —
> é para lá que toda tela foi, porque criar `app/coisa.tsx` é o caminho de menor resistência do
> Expo Router. **A gramática inverte o default:** quem quiser sair do shell tem de passar por
> uma das três perguntas anteriores e responder "sim". *Não é a lei que precisa de disciplina;
> é a exceção que precisa de justificativa.*

### 3.1 Cercas mecânicas de review

- **Nenhum `headerShown` em componente de tela** — só em `_layout`. Grep: `headerShown` fora de
  `app/**/_layout.tsx` é violação da regra derivada 3.
- **Nenhuma rota nova em `app/*.tsx` (raiz)** sem estar declarada como balde 3 ou 4 na issue.
  Grep: arquivos novos no topo de `app/` são a assinatura do defeito que esta lei corrige.
- **Toda tela do balde 2 mostra a barra de tabs no screenshot do gate.** Verificável no shot,
  sem ler código — e é o critério que o Paulo consegue aplicar sozinho.

---

## 4. Classificação de todas as rotas de hoje

Origens verificadas por grep, não presumidas.

| rota | origem real | balde | o que muda |
|---|---|---|---|
| `(tabs)/daily-digest` | raiz (`app/index.tsx`, o `Redirect`) | **1 TAB** | nada — é a aterrissagem pós-funil |
| `(tabs)/(health)/health` | tab | **1 TAB** | nada; passa a **hospedar** as telas de saúde |
| `(tabs)/(dr-pet)/dr-pet` | tab | **1 TAB** | nada |
| `(tabs)/(pet-profile)/pet-profile` | tab | **1 TAB** | nada |
| `/vaccinations` | `HealthHub`, `DailyDigest` (`DigestRecordRow` e `NextCareCard`) **e** `NinoInterview` (item de vacina do plano) | **2 PUSH** | **duas tabs de origem, lacuna §5.1 FECHADA em 2026-07-29: a tela é registrada NOS DOIS stacks** (`(health)` e `(hoje)`). Quem empurra de Saúde fica em Saúde, quem empurra da Hoje fica na Hoje, e o `back` devolve a origem de verdade. Fora dos dois grupos (funil, deep link) resolve para **Saúde**, que continua a dona canônica |
| `/medications` | `HealthHub`, `DailyDigest` (`NextCareCard`) **e** o sheet de dose (`AppProviders`, "abrir agenda") | **2 PUSH** | **gêmea nos dois stacks pela §5.1** (mesma razão de `/vaccinations`: a Hoje o alcança). A origem do sheet de dose é o que sobrou da §5.2 — o lembrete abre o sheet, e só o botão "abrir agenda" navega |
| `/weights` | `HealthHub` **e** `DailyDigest` (`DigestRecordRow`) | **2 PUSH** | **gêmea nos dois stacks pela §5.1** |
| `/diets` | `HealthHub` | **2 PUSH** | migra para o stack de Saúde |
| `/medical-history` | `HealthHub` | **2 PUSH** | **migra para o stack de Saúde e entra na migração** — hoje é `formSheet` no raiz, e **é o critério que manda, não o que já está construído** (ver §4.1) |
| `/weight-entry` | `WeightCurve` (CTA "Registrar peso" e o "editar" de cada registro) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário de peso, no stack de Saúde. Era **form permanente dentro da lista**, não um sheet: a lista não tinha nem afordância de "adicionar". `petId` e `id` viajam por params (`id` ausente = criar); o registro sai do cache do React Query da lista, e "salvar" volta pelo back nativo. Não é sheet pela emenda da pergunta 3 (§3). **Também registrada no stack da Hoje (§5.1, 2026-07-29):** é a continuação de `/weights`, e continuação sem gêmea despeja o tutor no meio do formulário |
| `/medical-record` | `MedicalHistory` (CTA do estado vazio, "Adicionar registro" e o "editar" de cada card) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário de registro médico, no stack de Saúde. Sai o `showForm` que trocava a lista pelo form na mesma tela (o "voltar" nativo saía da tela em vez de fechar o form). Mesmo par de params e mesmo caminho de volta do `/weight-entry` |
| `/immunization` | `VaccinationWallet` (as linhas do núcleo, as linhas de vacina extra e "Adicionar outra vacina" — grep `pathname: '/immunization'`, origem única) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário da carteira de vacinação, no stack de Saúde. Sai o `showForm` que trocava a carteira pelo form na mesma tela, e com ele o "Cancelar". **É a única das seis com um terceiro param:** as linhas do NÚCLEO são afordância de criar antes de existir registro, então "tocar na antirrábica não registrada" é um criar que já sabe QUAL vacina é — viaja `coreVaccineKey` (enum do contrato), e o nome é resolvido nas duas pontas por `coreVaccineNameKeys` + `t()`, nunca serializado no param. Editar continua só com `id`, do cache da lista. "Excluir" atravessou pro formulário porque é o único caminho de exclusão da carteira (a linha ABRE o registro, não oferece excluir). **Também registrada no stack da Hoje (§5.1, 2026-07-29):** continuação de `/vaccinations` |
| `/diet-plan` | `DietPlan` (o CTA do estado vazio, "Adicionar plano" e o "editar" de cada card — grep `pathname: '/diet-plan'`, origem única) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário do plano de alimentação, no stack de Saúde. Mesmo par de params do `/weight-entry` (`petId` + `id`), mas **a semente tem uma metade ASSÍNCRONA**: o interruptor de lembretes vem de uma leitura de disco (`hasDietReminders`), e era o `edit()` da lista que a esperava antes de mostrar o form. Ela virou query (`useDietReminderFlag`) e o portão da rota espera as **duas** metades antes de montar o formulário — nada é semeado por `useEffect` depois de montar. Excluir ficou na lista (é ação de linha) |
| `/medication-treatment` | `MedicationCalendar` (o CTA do estado vazio, "Adicionar" e o "editar" de cada tratamento — grep `pathname: '/medication-treatment'`, origem única) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário de TRATAMENTO, no stack de Saúde. `petId` + `id`, tratamento lido do cache da agenda. **Só o formulário migrou:** a navegação de dia fica na agenda (é a lente das doses, e o `back` tem de devolver o dia que o tutor olhava) e o warm-up de permissão também (liga os lembretes da agenda inteira; duplicá-lo aqui criaria uma segunda origem para o mesmo `source: 'medication-calendar'`, a ambiguidade da lacuna §5.1). O sheet de dose do #380 não é tocado. A rota passa a MESMA copy genérica de lembrete que a agenda passa, porque compartilham a `queryKey` e qualquer uma pode ser quem dispara o fetch. **Também registrada no stack da Hoje (§5.1, 2026-07-29):** continuação de `/medications`. O `/permission-warmup` continua SEM gêmea, e é o mesmo argumento que esta linha já fazia — sheet não pertence a stack nenhum |
| `/pet-profile-form` | `PetProfile` (o "Criar perfil" do estado vazio e o "Editar perfil" do documento — grep `router.push('/pet-profile-form')`, origem única) | **2 PUSH** | **rota nova (#404, regra 1)** — formulário de cadastro do pet, no stack de **Perfil** (a única das seis fora de Saúde). Sai o par `editing`/`creating`, que era o `showForm` desta tela com dois nomes. **Contrato de params VAZIO:** `usePetProfile()` é query de singular (`/pets` → `pets[0]`), então não há identidade a carregar e o modo (criar × editar) sai do próprio cache. Consequência: o portão de "semente em mãos" vale para os DOIS modos, não só editar — montar com a query em voo nasceria em "criar" e salvar criaria um segundo pet. O sheet `/size-reference` (#573/#586) continua sendo empurrado de dentro do formulário: sheet não pertence a stack nenhum (§4.2) |
| `/pet-health-export` | `PetProfile` | **2 PUSH** | migra para o stack de Perfil — *gera o link e depois o **gerencia** (renova, revoga, QR): não termina* |
| `/pet-share` | `PetProfile` | **2 PUSH** | migra para Perfil |
| `/settings` | `PetProfile` | **2 PUSH** | migra para Perfil |
| `/nino-evolution` | `NinoBondCard` (usado no `DailyDigest`) | **2 PUSH** | migra para o stack de **Hoje**; já tem `headerShown: true` declarado no raiz |
| `/permission-warmup` | `capture`, `MedicationCalendar`, `DailyDigest` | **3 SHEET** | **quatro origens, e o balde resolve**: sheet não pertence a stack nenhum |
| `/share-format` | `SingleReveal` | **3 SHEET** | escolher formato tem fim — fecha, não navega |
| `/pet-share-format` | `PetShare` (`src/screens/PetShare/index.tsx`) | **3 SHEET** | escolher formato tem fim — fecha, não navega; conversão do `SharePickerSheet` (componente in-screen, prop `visible`), mesma razão do `/share-format` (#508) |
| `/consent` | `capture` (CTA de câmera/galeria) **e** `Onboarding` (CTA da prova) | **3 SHEET** | LGPD (#116): aceitar/recusar consentimento tem fim — fecha, não navega. Convertido de componente in-screen (`ConsentSheet`, prop `visible`) pelo #338, mesma razão do #508 |
| `/another-cartoon` | `AnonHome` | **3 SHEET** | escolher **de quem** (e o motivo, se "do mesmo pet") tem fim — a rota devolve a escolha por `useSheetReturnStore` e fecha, e é a origem que decide empilhar `/capture` |
| `/new-cartoon` | `PetProfile` | **3 SHEET** | escolher o **motivo** (sem "de quem" — o `petId` já viaja pela origem, #369) tem fim — a rota devolve o motivo por `useSheetReturnStore` e fecha, e é o Perfil que decide empilhar `/capture`. Convertido de componente in-screen (`NewCartoonSheet`, prop `visible`) pelo #508, mesma razão do #338/#347 |
| `/size-reference` | `PetProfile` (o "?" na linha do rótulo "Porte", formulário de edição) | **3 SHEET** | consultar o que "pequeno/médio/grande" vale em quilos tem fim — informa, fecha e não navega. Rota `formSheet` pelo **default** do §4.2 (nasce de um toque na tela, não precisa sobreviver à troca de rota), e por isso NÃO virou componente com prop `visible` — ver #573 |
| sheet de dose (#380) | notificação de lembrete, inclusive em cold start | **3 SHEET**, pela **exceção** do §4.2 | overlay global, sem rota — é o caso nomeado que a regra do §4.2 prevê |
| `/onboarding` · `/capture` · `/sign-up` · `/plan` | funil | **4 FULL-SCREEN** | nada — o corredor é o único lugar onde perder o shell é correto |
| `/paywall` | `PetProfile` (linha "Nino Pro") **e** `DrPetQuotaCard` | **2 PUSH** | **lacuna §5.3 FECHADA em 2026-07-29 (#502)** — a rota saiu do raiz e virou `(tabs)/(pet-profile)/paywall.tsx`. `monetization.md` chama o paywall de *"destino de um gesto voluntário, nunca passagem"*, e destino com endereço permanente é a definição do balde 2. Perfil é a tab dona porque é lá que mora o endereço fixo; o Dr. Pet é a **segunda origem declarada** (§5.1), com o custo conhecido: empurrar de lá troca para a tab Perfil. `headerShown: false` fica no `_layout` pela MESMA razão do §4.3 — a tela já desenha o próprio cabeçalho (título grande + X, spec-05), e o header nativo empilharia um segundo título e uma terceira saída numa superfície que tem exatamente duas por spec |
| `app/index` | raiz | *portão* | não é tela: é o `Redirect` que decide funil × shell |

> *Origens citadas por **arquivo e trecho**, não por número de linha: endereço envelhece, trecho
> se confere com um grep. (Regra adotada com o Sherlock, 2026-07-22 — e provada no mesmo dia:
> três PRs em voo moveram linhas que outros PRs citavam.)*

**O padrão que a tabela revela:** as telas de saúde e de perfil são **todas** balde 2, e
**nenhuma** delas está no stack certo. A migração não é caso a caso — é um movimento só.

#### Perder o shell não é o mesmo que não ter saída (avaliação da #371, 2026-07-25)

Balde 4 diz que o funil **não tem chrome de navegação**, e isso continua valendo. Não diz que o
tutor fica preso. As três rotas do corredor foram avaliadas uma a uma:

- **`/capture` — ganhou saída, e precisava.** É a única do corredor onde o tutor entra num
  compromisso (abrir a câmera, tirar foto) que ele pode querer desfazer, e era a pior das três
  porque se chega nela por `router.replace`: **não havia pilha para voltar** mesmo que um botão
  existisse. A saída (`capture-exit`) decide assim, nesta ordem: **com pilha** volta de onde veio;
  **autenticado sem pilha** vai para o Perfil; **anônimo sem pilha** vai para onde
  `resolveAnonReturnDestination` mandar, com duas exceções que existem para não fazer laço — o
  destino `/capture` vira welcome (laço direto), e o destino `/anon-home` leva `skipResume`, porque
  a casa empilha `/capture` sozinha quando há job em voo (laço de um pulo). A leitura do disco
  acontece **no toque**, não na montagem: o cartoon nasce no meio da sessão, e um destino resolvido
  cedo manda para o welcome quem já tem cartoon salvo. Aparece em todos os estados menos o reveal
  — **inclusive nas paredes de cota**, onde o outro botão aponta para dentro ("voltar para a
  captura") e desistir é mais provável.
- **`/onboarding` — não ganha, e o motivo é que ela não é um beco.** É a **primeira** tela do
  funil: não há "de onde" voltar, e o gesto de sair dela é fechar o app, que o sistema já oferece.
  Dar um "sair" ali seria um botão que não leva a lugar nenhum. O que a tornava um problema não era
  a falta do botão e sim o funil **não terminar** em lugar nenhum — e isso fechou por outro
  caminho: com a casa anônima (#347), o portão do `app/index.tsx` e os guards do #370, o funil
  agora sempre desemboca em algum lugar que reconhece o tutor.
  *Registro honesto:* para o tutor de primeira viagem, com o disco vazio, a saída da captura
  devolve a `/onboarding` — e de lá o único caminho adiante é a própria captura. Não é laço (ele
  escolhe quando avançar), mas também não é libertação: sem cartoon salvo **não existe** outro
  lugar para onde mandá-lo. Some no dia em que houver algo antes do funil.
- **`/plan` — fora do alcance desta issue.** Deixa de ser beco quando a aterrissagem pós-funil
  mudar o destino do CTA; enquanto isso não acontece, continua listada aqui como pendência, não
  como decisão tomada.

*Registrado aqui em vez de só na issue porque "por que esta rota não tem saída" é pergunta que
volta — e resposta que mora só numa issue fechada não é encontrável por quem for mexer no funil.*

### 4.1 `/medical-history` — a linha em que a régua quase cedeu

Na primeira versão desta tabela eu classifiquei o histórico médico como **sheet**, justificando
que *"já é `formSheet` no raiz, só confirma o balde"*. **Estava errado, e o defeito é pior que a
classificação:** rodando as quatro perguntas, o histórico não é raiz de tabs, exige sessão, e
**não tem ação que o encerre** — é uma lista de registros que se navega, e onde se cria, edita e
apaga, **a mesma anatomia de `/vaccinations` e `/medications`**. Logo, sobrou: **balde 2**.

> **A única linha em que a lei encontrou implementação preexistente foi a única em que a lei
> cedeu.** Isso inverte a direção da régua: a classificação passou a sair do que o código já
> faz, e não do critério — que é exatamente o vício que esta gramática existe para matar. *Uma
> régua que concorda com o que já está construído não mede nada.*

E custava caro: o próprio §4 conclui que as telas de saúde são **todas** balde 2 e que a
migração é **um movimento só**. Histórico médico é registro de saúde irmão de vacinas — ainda
mais depois da **#382**, que o tornou **grátis e de primeira classe**. Deixá-lo de fora abriria a
primeira exceção da lei no dia em que ela nasceu.

*Correção creditada ao round 1 do Sherlock no #379.*

### 4.2 O eixo que faltava no balde 3: **sheet é rota ou é overlay?**

O balde 3 dizia *"fecha, não navega"* — o que fixa o **comportamento**, mas não a **arquitetura**.
E as duas formas **já convivem no app**, sem serem variação de estilo:

| | **rota `formSheet`** (expo-router) | **overlay global** (montado no `AppProviders`) |
|---|---|---|
| URL / deep link | **tem** | não tem |
| back do sistema | **fecha o sheet** | **não o enxerga** |
| navegação concorrente | comportamento definido | pode acontecer **por baixo** dele |
| exemplo vivo | `/medical-history` | sheet de dose (**#380**) |

**Regra (decisão do Maestro, 2026-07-22) — default com exceção nomeada e validade:**

- **Default: rota `formSheet` do expo-router.** É o padrão nativo do iOS, tem URL, tem gesto de
  voltar e tem comportamento definido sob navegação concorrente.
- **Exceção nomeada: quando o sheet precisa sobreviver à troca de rota.** É o caso do **#380**:
  ele nasce de uma notificação e pode chegar em **cold start, antes de a árvore de navegação
  montar** — não há rota para empurrá-lo.
- **Validade: até o gate do Paulo no #380**, onde ele **vê a coisa funcionando** em vez de
  decidir no abstrato.

> **Por que isto não é mais uma lacuna:** sem a regra, o #380 preencheria o eixo **por omissão**
> — a primeira implementação viraria o padrão só por ter chegado primeiro. Com ela, o #380
> preenche **por exceção declarada**. *É a diferença entre a primeira aplicação da lei e o
> primeiro legado da lei.*

*O eixo de **altura** (detents) ficou em aberto até 2026-07-29 — a regra está no §4.2.1, logo
abaixo, e a lacuna §5.4 está tachada.*

### 4.2.1 Altura do sheet: `fitToContents` é o default, e a exceção nomeia a FORÇA

> Fecha a lacuna §5.4. **Decisão de forma, não de arquitetura** — não reabre nada do §4.2.

A pergunta que a lacuna fazia era *"quando uma tarefa merece meia tela e quando merece a tela
inteira?"*. **Ela estava mal feita**, e a prova é o inventário que ela produziu: nove rotas de
sheet, três alturas, nenhuma justificativa comum — `fitToContents` em quatro, `[0.75, 1]` em
quatro, `[0.5]` em uma. Pergunta que pede julgamento de *importância* é respondida de novo a cada
PR. Altura de sheet não é isso: é consequência **medível** de duas forças que impedem o sistema de
medir o conteúdo sozinho. Enunciada assim, ela se responde olhando o código, que é o critério do
§3.

**A regra:**

1. **Default: `sheetAllowedDetents: 'fitToContents'`.** O sheet fica exatamente do tamanho da
   tarefa. É a única altura que **não pode nascer curta demais para o próprio conteúdo** — o
   defeito #574 (ação sob o home indicator) e o #508 (CTA fora do alcance) são os dois nomes do
   mesmo erro, e os dois só existem onde alguém fixou uma altura à mão.
2. **Exceção — e ela nomeia qual das DUAS forças se aplica, na issue e no comentário do
   `<Stack.Screen>`:**
   - **(a) O conteúdo ROLA.** Um `ScrollView` não tem altura intrínseca: com `fitToContents` o
     sheet nasce sem saber medir e o CTA sai do alcance do toque. Medido no device no #508, e
     limitar o `ScrollView` por `maxHeight` **não** resolve. É o caso de `/another-cartoon` e
     `/new-cartoon`, cujo corpo é o `CartoonReasonStep`.
   - **(b) O conteúdo recebe o TECLADO.** O §3 já registrava que *"num sheet a detente briga com
     o teclado"*: o teclado come o fundo do sheet, e um sheet do tamanho do conteúdo termina
     **embaixo** dele. É o caso de `/sign-in` e `/sign-up`.
3. **Quando a exceção vale, a altura é `[0.75, 1]` — uma só, para o app inteiro.** A exceção diz
   *que* precisa de altura fixa; ela **não** reabre *qual*. Foi essa segunda pergunta, respondida
   por PR, que produziu as três alturas que a §5.4 media. No código a constante é
   `TALL_SHEET_DETENTS` (`app/_layout.tsx`) — um número num lugar só.
4. **Detente NÃO é conserto de teclado sozinha.** Na exceção (b) ela é metade: a outra metade é o
   conteúdo **rolar** por baixo do teclado (`ScrollView` +
   `automaticallyAdjustKeyboardInsets`). Sem a segunda metade, o conteúdo é menor que o sheet, não
   há o que rolar, e o CTA fica preso sob o teclado mesmo a 0.75. *Quem declarar a exceção (b) e
   parar na detente entregou meio conserto.*

**Consequência mecânica, aplicada em 2026-07-29:** `/permission-warmup` volta ao default. Ele não
puxa nenhuma das duas forças — título, balão do Nino e dois botões, sem rolagem e sem teclado — e
o `[0.5]` que tinha era altura escolhida por PR. O custo dela estava escrito: a #589 teve de
**dimensionar o mascote contra o orçamento do quadro** (`inline` 88pt em vez de `stage` 160pt,
com a soma em pontos no comentário do componente) porque o conteúdo precisava caber numa altura
decidida antes dele. Com `fitToContents` a dependência inverte — o sheet cabe no conteúdo — e a
escolha do mascote volta a ser o que o canon manda que ela seja: papel, não orçamento.

> **Por que "meia tela" não virou uma categoria:** porque não é conferível. "Esta tarefa merece
> metade" é gosto, e regra que depende de gosto é regra que vaza (§3). As duas forças acima se
> respondem com um grep: *o corpo tem `ScrollView`? o corpo tem campo de texto?*

### 4.3 `/daily-digest` — por que não ganha o header nativo das outras três raízes de tab (#377)

`/health`, `/dr-pet` e `/pet-profile` mostram `headerLargeTitle` nativo. `/daily-digest` não, e a
diferença **não é omissão** — é que ela já tem um cabeçalho, só que não é o do sistema: o corpo da
tela abre com `<NinoMascot>` centralizado seguido do próprio título grande
(`dailyDigest.title`) e do subtítulo, MESMO layout que o convite do Nino usa no restante do app
(#266). Ligar `headerShown: true` empilharia um segundo título do sistema **por cima** do que já
está lá — duas fontes de "Hoje" na mesma tela, uma nativa e uma desenhada.

Isso não é a mesma classe de problema que motivou a #377 nas outras rotas: lá, a tela **não tinha
nenhuma** afordância de voltar previsível — aqui ela tem, só que condicional
(`router.canGoBack()`, `screens/DailyDigest/index.tsx`), porque `/daily-digest` é a **raiz** da
tab Hoje na maior parte das sessões (sem pilha pra voltar) e só ganha uma pilha quando é aberta a
partir de uma notificação com `petId` (`providers/AppProviders.tsx`) — nesse caso o botão aparece.
Não é a mesma regra que as outras três raízes seguem (elas nunca têm botão de voltar: são sempre
raiz, nunca alcançadas por push), mas também não é a inconsistência sem afordância que a #377
mediu no §1.

**Registrado aqui como exceção, não como pendência:** mudar isto é decisão de design (redesenhar o
cabeçalho do "Hoje" para caber num header nativo, ou aceitar duas fontes de título) — fora do
escopo de higiene da #377, que conserta divergência contra a lei, não reabre layout aprovado.

---

## 5. Lacunas declaradas (o que esta gramática **não** resolve)

> Declaradas em vez de preenchidas: a gramática é decisão do Paulo, e completá-la por conta
> própria seria decisão nova sem gate.

1. ~~**Telas com duas tabs de origem.**~~ **FECHADA em 2026-07-29: a tela é DUPLICADA nos dois
   stacks** — o ramo que a própria lacuna já apontava como "o comportamento *correto* do iOS".
   *(Sem issue própria: a lacuna apareceu na implementação, como ela mesma previu, e fechou na
   branch `design/ui-foundation-e-telas` junto da reconstrução das telas.)*
   `app/(tabs)/(hoje)/` passa a registrar as mesmas seis telas de saúde que `(health)` registra
   (`/vaccinations`, `/weights`, `/medications` e a continuação de cada uma:
   `/immunization`, `/weight-entry`, `/medication-treatment`). Mesmos componentes de tela, segunda
   entrada no grafo; nenhum `router.push` do app mudou.

   **O que se mediu antes de decidir** (`renderRouter`, router de verdade): sem as gêmeas,
   `push('/vaccinations')` a partir de `/daily-digest` resolvia para `(tabs)/(health)/vaccinations`
   — a tab TROCAVA — e `back()` devolvia `/health`. Não é "voltar para a tab errada": é voltar para
   **o hub de Saúde, uma tela que o tutor nunca visitou**. É a violação literal do que o §2 escreve
   sobre o balde 2 — *"voltar devolve ao contexto de origem"*.

   **O critério que separa esta lacuna da §5.3, para as duas não se contradizerem:** *o tutor ainda
   tem o que fazer na origem depois de voltar?* A cota do Dr. Pet é uma **porta** — ele sai do chat
   para considerar assinar e não volta para continuar nada, então trocar de tab ali é honesto, e foi
   por isso que o paywall pôde ter uma tab dona só. A Hoje é uma **lista de pendências**: cada linha
   é um recado ("registre o peso", "a vacina venceu") e a lista continua existindo depois do
   primeiro item. **Porta troca de tab; lista fica.**

   **Por que seis e não três:** gêmea parcial é PIOR que nenhuma, e isso também foi medido — de
   `(hoje)/vaccinations`, um push para `/immunization` sem gêmea saltava para `(health)` e o `back`
   despejava o tutor **no meio do formulário**, mais fundo e mais surpreendente. O conjunto é o
   **fecho transitivo** do que a Hoje alcança. `/permission-warmup` fica de fora porque sheet não
   pertence a stack nenhum (§4.2), e `/pet-profile` porque é raiz de tab.

   **A propriedade do endereço NÃO mudou, e isso é o que segura o §4 de pé.** O expo-router resolve
   um href sem grupo preferindo a rota do **grupo atual**; fora dos dois grupos (deep link `nino://`,
   funil `/nino-interview`, Perfil) ganha a primeira correspondência da árvore, e `(health)` vem
   antes de `(hoje)` em ordem de diretório. **Saúde continua a dona canônica de `/vaccinations`.**
   *Consequência assumida:* isso depende da ordem alfabética dos grupos — renomear um grupo pode
   inverter, e aí o deep link passa a abrir a cópia da Hoje (mesma tela, mesma barra de tabs, outro
   `back`). Degradação conhecida, cercada, não defeito silencioso.

   **Cerca:** `src/__tests__/hoje-tab-telas-de-saude.test.tsx`. O mapa de rotas do teste é lido do
   **disco**, não escrito à mão — com o mapa à mão, apagar uma gêmea deixava os testes de
   comportamento verdes, porque eles montavam a rota que o mapa declarava e não a que o app tem. Ela
   cobra as três afirmações (a pilha da Hoje, o endereço canônico de Saúde, o fecho transitivo lido
   da fonte), e a terceira é a que impede o apodrecimento: rota nova empurrada de dentro de uma
   gêmea sem a própria gêmea reprova.
2. ~~**Entrada por notificação (deep-link).**~~ **FECHADA pela regra do §4.2 + a #380.** Esta
   lacuna descrevia o `AppProviders` empurrando `/medications` de fora de qualquer tab; **a #380
   remove esse push** e passa a abrir a confirmação de dose num **sheet overlay**, que é a
   exceção nomeada do §4.2 — o lembrete deixa de navegar para lugar nenhum, então não há stack
   de aterrissagem a decidir. *Fica registrada, tachada e com a data, em vez de apagada: lacuna
   que some sem dizer como fechou reabre com outro nome.*
3. ~~**Onde o paywall passa a morar.**~~ **FECHADA em 2026-07-29 (#502): balde 2, push no stack
   de Perfil** (`app/(tabs)/(pet-profile)/paywall.tsx`). A rota **mudou de casa, não ganhou uma
   segunda** — `git mv` do raiz, então `/paywall` continua resolvendo e não há colisão de rota.
   Duas entradas declaradas, as duas que `monetization.md` §4 já nomeava: a linha "Nino Pro" no
   Perfil (endereço permanente) e o card de cota do Dr. Pet (superfície de desejo). Nenhuma em
   superfície de confirmação de cuidado nem no histórico médico.
   **A decisão trouxe consequência, e ela está paga:** as duas aterrissagens do paywall eram
   `router.replace('/pet-profile')`, o que só fazia sentido quando ele vinha do funil; agora que é
   push, a saída honesta é `canGoBack() ? back() : replace('/')` — quem entrou pela cota do Dr. Pet
   volta para o chat. Sem pilha, delega ao portão do `app/index.tsx`, que é o mesmo fecho do
   `/plan` e da captura, e é o que preserva a propriedade do #370 (anônimo nunca é despejado no
   shell). *Consequência assumida:* o paywall passou a viver **dentro da área autenticada** — o
   anônimo não o alcança. Não é regressão (a aresta do funil morreu na #375), mas é efeito do
   endereço, e fica escrito. Cerca: o inventário `DECLARED_PAYWALL_DOORS` em
   `src/__tests__/aterrissagem-pos-funil.test.ts` reprova uma porta a menos **e** uma porta a mais.
   *(Tachada com data e forma de fechamento, como a §5.2 — lacuna que some sem dizer como fechou
   reabre com outro nome.)*
4. ~~**Altura do sheet (detents) — só o eixo de altura.**~~ **FECHADA em 2026-07-29: regra no
   §4.2.1** — `fitToContents` é o default, e a exceção **nomeia a força** que impede o sistema de
   medir o conteúdo (o corpo ROLA, ou o corpo recebe o TECLADO), com uma única altura de exceção
   (`TALL_SHEET_DETENTS = [0.75, 1]`, `app/_layout.tsx`).
   **A pergunta original saiu errada, e é isso que fechou a lacuna:** *"quando uma tarefa merece
   meia tela"* pedia julgamento de importância, e por isso cada PR respondeu diferente — quatro
   rotas em `fitToContents`, quatro em `[0.75, 1]`, uma em `[0.5]`. A regra troca o julgamento por
   duas perguntas de grep (*o corpo tem `ScrollView`? tem campo de texto?*), que é o mesmo critério
   cobrável do §3. Consequência aplicada no mesmo dia: `/permission-warmup` largou o `[0.5]` e
   voltou ao default — ele não puxava nenhuma das duas forças, e o quadro fixo era o que obrigava a
   #589 a dimensionar o mascote contra um orçamento de pontos.
   *(Tachada com data e forma de fechamento, como a §5.2 e a §5.3 — lacuna que some sem dizer como
   fechou reabre com outro nome.)*

---

## 6. Critérios de aceite desta lei

- [ ] **Toda issue que cria uma tela declara o balde** — e o reviewer confere rodando as quatro
      perguntas do §3, nessa ordem.
- [ ] **Todo sheet novo é rota `formSheet`**, salvo exceção **nomeada na issue** de que ele
      precisa sobreviver à troca de rota (§4.2). Regra provisória até o gate do Paulo no #380.
- [ ] **Todo sheet novo nasce `fitToContents`** (§4.2.1); detente explícita só com a força nomeada
      (rolagem ou teclado) no comentário do `<Stack.Screen>`, e usando `TALL_SHEET_DETENTS`.
- [ ] **Nenhuma tela de detalhe nova em `app/*.tsx` (raiz)** sem ser balde 3 ou 4 declarado.
- [ ] **Nenhum `headerShown` fora de `_layout`** (regra derivada 3 / cerca §3.1).
- [ ] **Telas do balde 2 mostram a barra de tabs** no screenshot do gate do Paulo.
- [ ] **Aterrissagem pós-funil é `daily-digest`** — verificável no fluxo de ponta a ponta.
- [ ] **O shell de tabs não é alcançável sem sessão**, e o funil não exige sessão para salvar e
      compartilhar (#340).
- [ ] **As lacunas do §5 continuam declaradas** — quem as fechar fecha por decisão registrada.

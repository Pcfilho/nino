# Spec 10 — Set de emojis do Nino (mapa de uso)

> Frida (Design Director) · 2026-07-21 · Ordem do Paulo (via Maestro): set rosto-só do
> mascote em estilo emoji/sticker. Leva 1 (10 expressões) encomendada ao Pesquisador →
> `.context/design-gen/nino-emoji/`; a arte passa pela minha triagem de consistência e
> depois pelo gate Maestro+Paulo (mascote é identidade). Esta spec define O USO — vale
> antes e depois da arte chegar. Referências: pack §3 (mapa do mascote), spec 03
> (EmptyState), spec 08 (estados v2), ADR 0007.

## 1. Princípio — voz compacta, nunca o palco

O emoji é a **versão compacta do Nino para micro-momentos**: reactions, estados inline,
telas de sistema. **Não substitui o mascote de corpo inteiro nos palcos** (Hoje,
onboarding, EmptyState cheio, celebrações, espera de geração — pack §3.3). Regra de bolso:
superfície com espaço pra corpo inteiro (≥96pt) usa corpo inteiro; micro-momento (≤56pt)
usa emoji.

## 2. Inventário leva 1 × cerca de voz (ADR 0007)

Cada expressão tem um DONO DA VOZ — de quem é a emoção que ela representa:

| Emoji | Voz | Uso permitido | Proibido |
|---|---|---|---|
| coração | Nino ou tutor | celebração de vínculo, rating "a cara dele!" | — |
| estrelas | Nino | milestone, reveal micro-momentos | — |
| sorriso | Nino | estados "em dia", acolhimento | — |
| gargalhada | Nino | celebração média, conteúdo leve | — |
| sono | Nino | janela noturna (compact), "nada agendado" | — |
| concerned | Nino (pelo PET) | pendência médica inline, erro de sistema | preocupação com o comportamento do TUTOR |
| pensativo | Nino ou tutor | loading inline, rating "não ficou", 404-busca | — |
| surpreso | Nino | 404/não encontrado, novidade | — |
| **triste** | **SÓ tutor/pet** | vocabulário do USUÁRIO (registro de humor do pet, reaction futura, sticker de share) | o NINO triste com o tutor — NUNCA em superfície do sistema |
| **raiva** | **SÓ tutor/pet** | idem (humor do pet, sticker) | idem — zero uso do sistema no V1 |

`triste`/`raiva` existem para completar o vocabulário de STICKER/registro — não têm
nenhuma superfície de sistema no V1. Se sobrar dúvida num uso novo: ADR 0007 decide.

## 3. Mapa de uso por momento (V1)

| Momento | Emoji | Nota |
|---|---|---|
| Rating do reveal (spec 01 §4) | coração ("A cara dele!") · pensativo ("Não ficou") | **emenda FUTURA, condicionada ao gate de arte (§6)** — até lá vale o 👍/👎 da spec 01 §4, vigente para a #231 em voo; mesma mecânica de auto-submit; pensativo > triste (feedback, não drama) |
| EmptyState **compact** (spec 03) | sorriso/sono conforme contexto | a variante CHEIA continua corpo-inteiro ≥96pt |
| Toast/linha de micro-celebração (spec 02) | estrelas ou gargalhada | só onde o mascote de corpo inteiro não couber |
| Pendência inline (chip "dose esperando") | concerned | par do estado v2 (spec 08), versão mini |
| Loading inline (chips, pull-refresh) | pensativo | espera LONGA (geração) continua palco corpo-inteiro |
| 404 / rota não encontrada | surpreso | copy gentil: "Ué, essa página fugiu 🐾" + 1 ação |
| Erro de sistema recuperável | concerned | nunca culpa; fato + retry |
| Janela noturna (superfícies mini) | sono | par do `sleeping` da spec 08 |
| **Sticker pack de share (WhatsApp)** | set completo (incl. triste/raiva) | candidato viral (H-series) — fora do V1, decisão de produto; o set já nasce pronto pra isso |

## 4. Especificação técnica do set (= meu checklist de triagem da leva 1)

- **Crop rosto-SÓ (regra do Paulo, gate de 2026-07-21 — critério verificável):** cabeça
  apenas, do topo das orelhas à linha do queixo/bochechas. **NADA abaixo do queixo: sem
  pescoço, sem tufo de peito.** Silhueta aproximadamente redonda (cabeça + orelhas),
  icônica/sticker — emoji, não retrato. Verificação objetiva: recorte sobreposto a um
  círculo — só as orelhas podem escapar dele.
- **Enquadramento idêntico entre as 10**: mesmo tamanho relativo do rosto no canvas 1:1 —
  sobrepostos, os 10 alinham olhos e focinho.
  *(Nota de processo: a leva 1 original veio orelhas→tufo do peito e a triagem validou a
  CONSISTÊNCIA interna sem barrar o desvio do criterio escrito — o gate pegou. Triagem
  agora confere primeiro contra este crop, depois consistência.)*
- **Likeness travada**: o mesmo Nenis dos assets (âncora `resting`), mesma paleta/traço;
  nada de reinterpretar o personagem por expressão.
- **Legibilidade a 24pt**: piso do emoji (inline em texto/chip). Teste: a expressão se
  distingue das vizinhas a 24pt? (coração×sorriso e concerned×pensativo×triste são os
  pares de risco).
- **Fundo transparente**, sem contorno duro, sem sombra projetada (o contexto dá o fundo).
  **Emenda 2026-07-21 (ao ver os assets integrados no #287):** o set entregue tem uma **borda
  creme de recorte** (die-cut), suave — não é o "contorno duro" que esta linha bane, e para o
  **sticker pack** ela é *necessária*: é a borda que faz a peça ler sobre qualquer fundo de
  conversa. Fica aprovada, com a cerca de uso que ela cria:
  > **Sticker do Nino vive sobre o papel (`background`), nunca sobre superfície colorida.**
  > Sobre o creme a borda desaparece; sobre chip, blob ou disco ela vira halo de figurinha
  > colada. Se algum dia um sticker precisar ir para cima de cor, é uma variante **sem borda**,
  > não a mesma peça.
  Corolário já aplicado na spec 01 §4: o realce de seleção do rating **não usa halo atrás** —
  borda creme + halo pêssego seriam dois halos concêntricos.
- **Dimensão (emenda 2026-07-21):** o set foi encomendado e entregue em **1024×1024** — pedido
  meu na #265, e superdimensionado para todo uso do V1. No app o sticker aparece a ≤48pt
  (144px em @3x), e o custo relevante não é o arquivo e sim a **memória**: 1024² RGBA são ~4MB
  por peça **já decodificada** (dois no rating = 8MB; um seletor com os 10 = 40MB).
  **Dimensão canônica no bundle: 512×512** — é exatamente o padrão de sticker do WhatsApp (§3)
  e ainda deixa ~3.5× de folga in-app. Aplicado já na integração (#287, a pedido do Maestro:
  reamostrar custa um `sips`, e 4MB de RAM por peça não se adia). Os originais em full-res
  ficam em `.context/design-gen/`, então reamostrar não perde nada — e é por isso que a regra
  é **512 no bundle, full-res no design-gen**, não "512 em todo lugar".
- **Consistência de olhar**: frontal ou 3/4 único pro set inteiro — não misturar.
- Nomes de arquivo: `nino-emoji-<expressao>.png` (kebab, sem acento).

**Exceções aprovadas no re-gate (Paulo, 2026-07-21 — set oficial):**
- **`pensativo` mantém a patinha no queixo** — exceção deliberada à regra "nada abaixo do
  queixo": o gesto É a expressão (paridade com o 🤔 canônico, que tem a mão). Vale só para
  esta peça; nenhuma outra ganha elementos de corpo por analogia.
- **Bigodes**: em 4 peças (preocupado/triste/gargalhada/raiva) os bigodes atravessam o
  contorno die-cut; nas demais ficam internos. Aceito como está (invisível a 24pt);
  **uniformizar (todos die-cut) na passada da leva 2** — que segue adiada.

## 5. Leva 2 (ADIADA pelo Paulo no gate de 2026-07-21 — não produzir agora)

Candidatas registradas pelas lacunas do mapa, para quando o Paulo liberar: **comemorando**
(confete/festa — milestone tem hoje só "estrelas") · **curioso** (trait de arquétipo +
estados de descoberta) · **carinho/abraço** (acolhimento no retorno) · **dr-pet de
jaleco** (rosto com estetoscópio — avatar mini do espaço Dr. Pet, spec 07) · **piscada**
(confirmações leves/share).

## 6. Critérios de aceite

- [ ] Leva 1 triada pelo checklist §4 (relatório meu por expressão: aprovada/refazer) →
      gate Maestro+Paulo antes de qualquer integração.
- [ ] Assets aprovados entram em `apps/mobile/assets/emoji/` com os nomes §4.
- [ ] Primeiras integrações na ordem do mapa §3: rating do reveal → 404/erro →
      EmptyState compact (cada uma dentro da issue da tela dona, não como varredura).
      - [x] **rating do reveal** — `RATING_STICKERS` (`coracao`/`pensativo`, 48pt) no #280.
      - [x] **erro** — `preocupado` a 32pt no banner de falha de geração (#387, 2026-07-25).
            A cerca de fundo do §4 foi resolvida por MEDIÇÃO DIRETA, não por analogia. O anel
            die-cut real do `nino-emoji-preocupado.png` foi extraído (pixels opacos com vizinho
            transparente) e **não é creme saturado, é branco-quente**: `#FEFAEE`, `#FEFCF3`,
            `#FEF8EB`, borda externa `#FFFFFF`. Contra o fundo do banner (`muted` #F1ECE4) isso
            dá **1.13–1.18:1**; contra o papel (`background` #FBF7F2), **1.02:1**. O anel tem
            ~8px de 512 no asset, ou seja ≈0.5pt a 32pt. Não há anel de recorte visível sobre
            `muted`. A cerca continua valendo para superfície COLORIDA de verdade (`accent`,
            `primary`, escuros) — `muted` é papel da mesma família.
      - [ ] **404** — `surpreso`. **Não integrável hoje**: não existe rota `+not-found` em
            `apps/mobile/src/app/`, e `surpreso` não é usado em lugar nenhum do código. Fica
            aqui explicitamente para não sumir do rastro quando a rota nascer.
      - [ ] **EmptyState compact** — é a #395, ainda aberta.
- [ ] `triste`/`raiva` sem NENHUMA superfície de sistema no V1 (cerca §2 verificável).

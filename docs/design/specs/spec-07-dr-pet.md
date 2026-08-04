# Spec 07 — Dr. Pet completo (o espaço de confiança)

> Frida (Design Director) · 2026-07-21 · Spec da fila do Direction Pack v1 (§5).
> Constrói SOBRE o #244 (bolhas assimétricas + disclaimer verde-sálvia, em voo — merge
> iminente); cobre o que ficou de fora do escopo da #229. Alimenta a **#243** (chips).
> Referências: protótipo s9, tour (`.context/tour-build7/03-dr-pet.png`),
> `DrPetChat/index.tsx`, canon `monetization.md` (free = **3 msgs/dia** · pro = **30/dia**,
> emenda 2026-07-22), ADR 0007, #226 (legibilidade do cutout pequeno), #195 (overlap de header — fora
> daqui). Gate final: screenshot do Paulo.

## 1. Princípio

Dr. Pet é o espaço de CONFIANÇA do app: o pet do tutor de jaleco, orientação ancorada nos
logs, disclaimer CFMV sempre visível. A paleta do espaço é a família verde/teal (saúde),
**zero laranja** — chat não é funil, e a regra 1-CTA-laranja aqui vira 0.

## 2. Header — o avatar de jaleco

- Avatar 46pt circular: cutout do pet (cartoon herói) sobre **disco sólido** radial
  `peach-highlight → brand-peach` — o disco é o piso de legibilidade do cutout pequeno
  (mesma solução do reveal; resolve o avatar ilegível do print 03 sem esperar o polish
  geral do #226). Detalhe de persona: colar/gola branca de jaleco na base do círculo +
  ponto teal (estetoscópio) — versão simplificada do s9; a skin `x1-drpet` completa entra
  quando o pipeline de Fantasias existir.
- Título = persona ("Dr. Mel") — já shipped. Subtítulo 12 ink-soft: "o {nome} de jaleco 🩺".
- Status "online" (ponto + label teal) — sinal de disponibilidade, some quando offline/erro.
- Overlap do header com o disclaimer é o **#195** — esta spec assume o header corrigido.

## 3. Fundo da tela

Proposta de token: **`paper-mint #F4F7F1`** (papel com 2% de verde, protótipo s9) como
fundo do chat — bolhas brancas/gradiente saltam e o espaço inteiro comunica "saúde" sem
gritar. Se o Paulo preferir manter `background` único no app, a spec funciona igual —
é um realce, não uma dependência (decidir no gate).

## 4. Chips de pergunta rápida (direção pra #243)

- Linha horizontal rolável ACIMA do input: pills brancas, borda hairline, 13 Quicksand
  bold, emoji + pergunta curta ("🍌 Pode comer banana?" · "🗓️ Hora do vermífugo?" ·
  "⚖️ Peso ideal?").
- **Tap = envia a pergunta** (não só preenche o campo) — 1 toque até o valor.
- Contextuais: variam por espécie (cão/gato) e, quando houver dado, pelo registro real
  ("⚖️ O peso de ontem está bom?" se pesou ontem). V1 = 3 fixas por espécie; contexto
  dinâmico é V1.1.
- Somem enquanto a resposta está sendo digitada (shimmer) e voltam depois. Máx 3 visíveis.
- `track('dr_pet_chip_tapped', { chip })`.

## 5. Chat vazio (primeira visita)

O print 03 mostra 2/3 de tela nua. Vira: bolha de boas-vindas (existe) + os 3 chips como
convite imediatamente abaixo dela (não colados no input) — o vazio se torna "3 caminhos
prontos". Sem mascote grande extra: o protagonista do espaço é o AVATAR no header, e a
conversa começa a um toque.

## 6. Limite free (**3 msgs/dia**, canon — emenda 2026-07-22) — upsell honesto

> **A cota virou diária** (era 5/semana; ver `docs/product/monetization.md`, emenda
> 2026-07-22). **A copy muda junto**, pela regra da spec 06 §4: *copy que nomeia a forma muda
> quando a forma muda* — "esta semana" com cota diária é mentira de interface. A filosofia
> (aviso antecipado, nunca cortar no meio, upsell como convite) não muda em nada.

- **Aviso antecipado, nunca corte no meio**: ao ENVIAR a penúltima mensagem do dia (a 2ª de 3),
  linha discreta sob o input: "Te resta 1 conversa hoje". Nada antes disso —
  contador permanente vira ansiedade.
- Esgotado: card no lugar do input (não modal bloqueante): "Suas conversas de hoje
  acabaram. Elas voltam amanhã — ou o plano completo libera o Dr. {nome} sempre." + botão
  outline pro paywall (**não laranja cheio**: upsell dentro do espaço de confiança é
  convite, não pressão — ADR 0007 §3) + "Ver histórico" segue livre.
- A resposta em andamento SEMPRE termina, mesmo que seja a última da cota.

## 6b. Teto do pro — "ilimitado justo" (~30/dia, tier-aware #259)

Mesma filosofia do §6 (aviso antecipado, corte nunca no meio), com UMA diferença
estrutural: **pro não recebe upsell** (já paga). O teto é enquadrado como o dia do
médico, nunca como falha do tutor:

- **Aviso** (~25/30): linha discreta sob o input — "O Dr. {nome} está quase no limite de
  hoje".
- **Teto atingido:** card no lugar do input (sem modal, sem parede fria): "Foram muitas
  conversas hoje! O Dr. {nome} volta amanhã cedinho 🩺" + **handoff CFMV**: "Se for algo
  urgente, procura um veterinário agora — em emergência, não espera nem o app." Uso
  intenso pode ser preocupação real de saúde: o teto é o momento certo de reforçar o
  encaminhamento, não de esconder. Histórico segue livre.
- Reset à meia-noite local; `track('dr_pet_pro_cap_hit')` para calibrar o teto com dado
  real (se usuários legítimos batem no teto com frequência, o número está baixo — o teto
  protege custo, não pode virar atrito de quem pagou).

## 7. Estados de sistema

- Typing: shimmer atual ✓ (nunca spinner). `replyStuck`: copy gentil recuperável ✓.
- Erro de envio: banner atual (`DrPetErrorBanner`) + texto devolvido ao campo ✓ — manter.
- Offline: status do header vira "offline" + input desabilitado com placeholder honesto
  ("Sem conexão — suas perguntas esperam aqui").

## 8. Tokens propostos

| Token (PROPOSTA) | Valor | Uso |
|---|---|---|
| `paper-mint` | `#F4F7F1` | Fundo do chat Dr. Pet (papel-verde de confiança, protótipo s9) — condicionado ao gate (§3) |

## 9. Critérios de aceite

- [ ] Header com avatar-disco legível + subtítulo de persona + status online.
- [ ] Chips (#243) conforme §4: tap-envia, por espécie, somem no typing.
- [ ] Chat vazio com chips-convite (§5).
- [ ] Fluxo de limite free conforme §6 — aviso antecipado, corte nunca no meio, upsell
      outline; copy revisada contra ADR 0007.
- [ ] Teto do pro conforme §6b — sem upsell, handoff CFMV no card, reset local,
      `dr_pet_pro_cap_hit` instrumentado (depende do backend tier-aware, #259).
- [ ] Zero laranja na tela; ações do espaço em teal/verde.
- [ ] Screenshots (vazio, conversa, limite esgotado) pro gate do Paulo.

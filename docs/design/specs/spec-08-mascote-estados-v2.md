# Spec 08 — Estados do mascote v2 + notificações em 1ª pessoa

> Frida (Design Director) · 2026-07-21 · Spec da fila do Direction Pack v1 (§5); expande o
> §3.2 do pack. Referências: ADR 0007 (espinha), teardown Duolingo×Finch
> (`docs/research/mascot-teardown-duolingo-finch.md` §2/§6), `NinoBondCard.tsx` (estados
> shipped), canon `monetization.md` (mini-set free = 3 expressões; set completo pós-pro),
> #246 (bond card sólido). Explorações de pose encomendadas ao Pesquisador (Nano Banana
> Pro) → `.context/design-gen/mascot-states/` (em produção; a arte final passa pelo gate
> do Paulo como qualquer tela). Gate final: screenshot do Paulo.

## 1. Estados novos

### `concerned` — a urgência permitida (ADR 0007 §2)
- **Gatilho objetivo:** dose pendente >2h após o horário, OU vacina vencendo em ≤7 dias,
  OU peso muito fora da curva (quando benchmark existir). Nunca por inatividade do tutor.
- **Arte:** preocupado COM o pet — olhar de lado, patinha no queixo/orelhas semi-caídas,
  postura de observação. PROIBIDO: lágrimas, tristeza, olhar acusatório pro "usuário".
- **Superfícies:** NinoBondCard (card fica neutro-quente, NUNCA vermelho; chip âmbar com o
  fato: "dose das 18:00 esperando") · notificação (§3) · badge do app (número, sem arte).
- **Saída do estado:** qualquer resolução (confirmar, adiar, registrar "não rolou") volta
  o estado normal — registrar o miss TAMBÉM acalma o Nino (dado honesto > cobrança).

### `sleeping` — presença viva sem cobrança
- **Gatilho:** janela noturna local (22h–6h) E sem pendência médica ativa (`concerned`
  vence `sleeping` — remédio de madrugada existe).
- **Arte:** enrolado, olhos fechados, sereno; zzz sutil opcional.
- **Superfícies:** NinoBondCard. Nunca bloqueia interação — tap acorda (transição suave
  pra `resting` + micro-haptic leve, detalhe de vida).

### Precedência de exibição (uma expressão por vez)
`celebrating` (transiente pós-cuidado, ~10s) → `concerned` (enquanto houver pendência) →
`happy` (cuidado em dia) → `sleeping` (janela noturna) → `resting`. `paused` é estado de
EVOLUÇÃO (não de expressão): coexiste, aparece só como texto no card.

## 2. Assets e fallback

Canon de custo: mini-set free = 3 expressões do PET REAL; `concerned`/`sleeping` usam o
**Arquétipo** (Nenis/Timtim/Bubu por espécie/corpo) até o set completo pós-assinatura.
Cadeia de fallback por superfície: expressão do pet → expressão do arquétipo → `resting`
do arquétipo. Nunca quebrar pra placeholder genérico cinza.

## 3. Notificações — a voz do Nino fora do app

Templates (1ª pessoa, fato pet-cêntrico + 1 ação, deep link pra superfície da ação):

| Momento | Copy (padrão) | Deep link |
|---|---|---|
| Dose na hora | "O {nome} tem dose às {hora} 💊" | sheet de dose (spec 02) |
| Dose atrasada (1 reforço, máx) | "A dose das {hora} do {nome} ainda está esperando" | sheet de dose |
| Vacina vencendo | "A {vacina} do {nome} vence {quando} 💉" | carteira |
| Retorno (>7d fora, máx 1/sem) | "Que saudade! O {nome} e eu estamos por aqui 🧡" | Hoje |
| Milestone | "O {nome} completou {marco}! 🎉 Vem ver" | celebração/share |

**Anti-padrões (duros):** nada de "você esqueceu…", nada de meta-guilt ("já que você não
responde…"), nada de mascote sofrendo na notificação, nunca >1 reforço por dose.

### Settings de intensidade (válvula do usuário, à la Duolingo — com piso gentil)
3 níveis em Configurações: **Essencial** (só dose/vacina do dia) · **Padrão** (essencial +
retorno + milestones) · **Completo** (padrão + dicas/curiosidades futuras). Os níveis mudam
FREQUÊNCIA e cobertura — o TOM é o mesmo nos três (o piso do ADR 0007 não é configurável).

## 4. Critérios de aceite

- [ ] Estados `concerned`/`sleeping` no contrato de expressões + precedência §1 (inclui
      "registrar miss acalma" e "concerned vence sleeping").
- [ ] Arte dos 2 estados aprovada pelo Paulo (explorações em `.context/design-gen/`) antes
      de integrar; fallback chain §2 implementada.
- [ ] Templates §3 em `resources.ts`; reforço de dose limitado a 1; deep links corretos.
- [ ] Settings de intensidade com 3 níveis (copy incluída) + analytics de mudança de nível.
- [ ] Screenshot do NinoBondCard nos 2 estados novos pro gate do Paulo.

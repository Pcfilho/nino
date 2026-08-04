# Spec 11 — Hoje "tudo em dia" (o palco all-done)

> Frida (Design Director) · 2026-07-21 · Spec sob demanda (pós-fila), despacho do Maestro
> sobre achado do tour build 7+ (`.context/tour-build7/01-hoje.png`: com tudo em dia, o
> palco fica ~2/3 vazio — Direction Pack §2, linha Hoje). Referências: protótipo s7 (o
> palco: saudação, bond card, rodapé — o protótipo NÃO desenha o all-done; esta spec fecha
> esse gap), ADR 0007, spec 02 §4 (a festa acontece no sheet), spec 03 (vazio ≠ all-done),
> spec 08 (estados canônicos + precedência), spec 09 (dark), spec 10 (emoji = micro-momentos).
> Gate final: screenshot do Paulo.
>
> **Cerca de despacho: spec para issue FUTURA** — nenhum builder em voo muda de rumo por
> ela; entra no grooming do Maestro como issue própria.
>
> **Emenda 2026-07-21 (retrofit pós-#280):** a conformidade do Reveal mostrou que **nada
> que vive só no bloco ASCII de anatomia é construído** — número constrói, prosa evapora.
> Esta spec passou pela mesma auditoria antes de virar issue: o §2 vira **normativo**, o
> mascote do palco ganha número (era "GRANDE"), e cinco itens que viviam só na prosa sobem
> para o §10. Nenhuma decisão de desenho mudou — mudou o que é conferível.

## 1. Princípio — all-done é prêmio, não lista vazia

A área "Hoje, o essencial" tem TRÊS estados, e cada um já tem dono:

| Estado | Condição | Dono |
|---|---|---|
| **Vazio** | Nenhum cuidado configurado ainda | Chaves `dailyDigest.empty*` existentes + padrão spec 03 |
| **Com pendências** | Há itens do dia por fazer | Lista de cards atual (protótipo s7) |
| **Tudo em dia** | ≥1 cuidado configurado E zero pendências hoje | **Esta spec** |

Hoje o terceiro estado é um card branco de duas linhas ("Tudo em dia por hoje") e ~2/3 de
tela nua — o app pune visualmente quem fez tudo, esvaziando-se justo no melhor dia do
tutor. Inverter: **all-done é o estado-prêmio**. A festa já aconteceu no sheet da última
dose (spec 02, camada média); a Hoje all-done é o **afterglow** — celebração calma do
vínculo, sem confete, o palco muda de "o que fazer" para "estamos bem juntos".

## 2. Anatomia do estado all-done

> **NORMATIVO** — cada linha deste bloco é requisito, não ilustração. Onde uma linha não
> tiver bullet correspondente no §10, o bullet está faltando (lei do pack: "número constrói,
> prosa evapora").

```
[saudação por período + nome (§3) — header do palco, todas as visitas]
[slot: banner de aniversário quando houver — costura M12, fora desta spec]
[mascote 140-160pt do palco + NinoBondCard — happy de dia / sleeping à noite (spec 08)]
[selo "Tudo em dia por hoje ✓" (§4) — teal/menta, com o fato do dia]
[card "Próximo cuidado" (§5) — informação, não tarefa]
[card "Descoberta do dia" (§6) — curiosidade pet-cêntrica na voz do Nino]
[card do lembrete único diário — existente, mantém como está]
```

O rodapé "Esqueceu algo ontem? Tudo bem 💛…" (protótipo s7) pertence ao estado **com
pendências** — no all-done não há o que esquecer e a frase viraria ruído; ausente aqui.

**Sobre o 140-160pt (emenda pós-#280):** a versão anterior dizia "mascote GRANDE", que não
é conferível e portanto não é requisito. A faixa sai da escala já vigente de presença do
Nino: 180-190 no welcome, onde ele é **protagonista** e divide a tela com quase nada
(spec 06 §2); 112 no `EmptyState`, onde é **anfitrião discreto** (spec 03 §2). Na Hoje ele
é o herói de um palco que ainda carrega selo, próximo cuidado e descoberta — presença de
protagonista, mas dividindo o palco. Fica no meio, e por isso é faixa e não número seco.

## 3. Saudação (substitui o título estático)

- "Bom dia/Boa tarde/Boa noite{, {tutor}}" — 22 Quicksand bold; nome do tutor quando o
  Clerk fornecer, senão só o período (sem placeholder). Sub em 15 Nunito `ink-soft` com o
  fato do dia (no all-done: "O {nome} está com tudo em dia 🧡").
- Substitui o par atual `dailyDigest.title`/`subtitle` ("Cuidados de hoje / Um resumo
  gentil…") em TODOS os estados — especificada aqui porque completa o palco (Direction
  Pack §2), mas não é exclusiva do all-done.
- Chaves novas seguem o padrão `petVoiceKey` existente onde a voz Tutor/Pet mudar o texto.

## 4. Selo "Tudo em dia por hoje ✓"

A versão passiva da celebração (par do teal de confirmação da spec 02 — teal/menta =
"cuidado registrado", nunca laranja):

- Row compacta (não um card-herói — o herói é o bond card): fundo `mint-soft`, ícone
  `checkmark.seal.fill` em `confirm`, título 17 Quicksand grafite, linha factual 12
  Nunito `sage-ink` (AA sobre `mint-soft` já validado).
- Linha factual = plural correto: "3 cuidados confirmados hoje" / "1 cuidado confirmado
  hoje" (i18n plural de verdade — nunca reencenar o "1 cuidados" do #248).
- **Variantes de copy:**
  - Dia comum: "Tudo em dia por hoje" + contagem.
  - Dia sem nada agendado (mas com cuidados configurados): "Dia livre de cuidados — só
    carinho 🧡" (alinha com o compact da spec 03), sem contagem.
  - Janela noturna (bond card em `sleeping`, spec 08): "Tudo em dia — até amanhã 💤".

## 5. Card "Próximo cuidado"

A tela continua útil depois do prêmio — responde "e agora?" sem criar tarefa:

- Fonte: o item futuro MAIS PRÓXIMO no tempo entre dose agendada e vacina a vencer
  (mesmos dados do digest engine). **Um card no máximo**; sem nada futuro, o card some
  (sem placeholder).
- Anatomia: ícone-tile 46pt (mesma família do protótipo s7) + caption 12 `ink-soft`
  "Próximo cuidado" + fato 15 Nunito grafite ("Vacina V10 · em 12 dias" / "Apoquel ·
  amanhã às 08:00") + chevron → navega à superfície dona (carteira/agenda).
- Tom: **informação, não tarefa** — sem checkbox, sem CTA laranja, sem urgência (se fosse
  urgente, `concerned` teria vencido e não estaríamos em all-done — precedência spec 08).

## 6. Card "Descoberta do dia"

O conteúdo de vínculo que preenche o palco sem inventar dever:

- Curiosidade pet-cêntrica na voz do Nino (1ª pessoa), espécie-aware (cão/gato),
  interpolando {nome}. Caption 12 `ink-soft` "Descoberta do dia" + corpo 15 Nunito
  (≤3 linhas). Emoji unicode permitido na copy (padrão das copies existentes); o mascote
  NÃO aparece neste card — o palco já tem o bond card (presença ≠ intensidade, pack §3.1).
- **Conteúdo curado estático**: ~30 curiosidades por espécie no bundle i18n; rotação
  determinística por dia (`dayOfYear % N`). Zero IA, zero backend, zero custo por
  visualização.
- Padrão de tom (exemplos que definem a régua):
  - gato: "Sabia que o ronronar do {nome} também acalma você? A frequência dele reduz o
    estresse dos dois. 🧡"
  - cão: "O olfato do {nome} é até 40x mais sensível que o seu — um passeio cheio de
    cheiros é como ler o jornal do dia. 🐾"
  - gato: "Gatos dormem até 16 horas por dia. O {nome} não está sendo preguiçoso — está
    recarregando o carinho."
- **Red-team de tom (ADR 0007):** curiosidade NUNCA vira cobrança implícita ("cães
  precisam de 2 passeios — você fez o seu?" ❌). Fato + afeto, zero dever. O lote curado
  passa pelo mesmo red-team de copy previsto no ADR antes de entrar.

## 7. Motion e detalhes de vida

- Entrada: fade+rise 250ms com stagger 80ms entre os blocos (mesma régua da spec 03).
  **Sem confete, sem bounce automático** — a camada de festa mora no sheet (spec 02 §4).
- Tap no mascote do bond card: micro-bounce + haptic leve (já coberto pela spec 08 no
  `sleeping` tap-acorda; no `happy` idem — detalhe de vida, não celebração).
- Reduce Motion: sem stagger, blocos aparecem juntos.

## 8. Dark (herda spec 09)

Selo `mint-soft` → tint alpha sobre `night-card` (mesma técnica dos gradientes festivos,
§3 da spec 09); textos `night-ink`/`night-ink-soft`; acentos mantêm hex; linha factual do
selo em dark usa `mint`/`sage` (claros — `sage-ink` foi calibrado para light; AA conferido
no shot). Dark entra como shot ADICIONAL no gate quando a tela implementar o modo.

## 9. Cercas

- **Issue futura** — nenhum builder atual muda de rumo (cerca do despacho).
- Banner de aniversário: só o SLOT na anatomia; a costura é M12/backlog.
- Curadoria completa das ~60 curiosidades (30/espécie) = tarefa de conteúdo da issue de
  integração; os 3 exemplos do §6 são a régua e eu reviso o lote.
- **Descoberta do dia nunca vira feature de IA**: conteúdo curado estático no bundle,
  ponto. Qualquer proposta futura de "melhorar com IA" (gerar curiosidade sob medida,
  chamar `apps/api`) é mudança de escopo — precisa de nova spec e do gate do Paulo, não
  entra por evolução silenciosa deste card.
- Quest de evolução visível = tela do Nino (pack §3.5), fora daqui.
- Estados vazio e com-pendências: intocados (donos na tabela do §1).
- Sem glass em nenhum bloco novo (núcleo emocional/conteúdo — mapa §4 do pack).

## 10. Critérios de aceite

- [ ] Saudação por período (+nome quando houver) substituindo título/subtítulo estáticos
      em todos os estados; sub factual no all-done.
- [ ] All-done renderiza selo + próximo cuidado + descoberta do dia — nunca mais o card
      único de 2 linhas com 2/3 de tela vazia; rodapé "esqueceu algo" ausente neste estado.
- [ ] Selo com plural correto e as 3 variantes de copy (§4), casando com `sleeping` à
      noite (spec 08).
- [ ] **Selo é ROW compacta, não card-herói** (§4) — o herói do palco é o bond card:
      fundo `mint-soft`, ícone `checkmark.seal.fill` em `confirm`, título 17, linha factual
      12 em `sage-ink`. *(Subiu da prosa: sem isto, "selo" passa como qualquer caixa branca
      com um check genérico.)*
- [ ] **Mascote do palco entre 140 e 160pt** (§2) — protagonista que divide palco, entre os
      180-190 do welcome e os 112 do `EmptyState`.
- [ ] Próximo cuidado: no máximo 1, informativo (sem checkbox/CTA laranja), some sem dado.
- [ ] **Próximo cuidado tem a anatomia do §5**: ícone-tile 46pt + caption 12 `ink-soft` +
      fato 15 + **chevron que navega à superfície dona** (carteira/agenda) — é um atalho,
      não um aviso mudo.
- [ ] Descoberta do dia: rotação determinística, espécie-aware, lote curado aprovado no
      red-team de tom (ADR 0007).
- [ ] Descoberta do dia é **zero IA, zero backend, zero custo por visualização**: o texto
      sai do bundle i18n local, sem nenhuma chamada de rede (nem a `apps/api`, nem a
      provider de IA) no caminho de render do card — verificável por inspeção do diff
      (nenhum fetch/React Query/serviço de IA no componente) e pelo card continuar
      renderizando idêntico em modo avião.
- [ ] **Descoberta do dia não tem mascote** (§6) e o corpo cabe em ≤3 linhas — o palco já
      tem o bond card; dois Ninos na mesma tela é intensidade, não presença (pack §3.1).
- [ ] **Zero glass em qualquer bloco novo** (§9): selo, próximo cuidado e descoberta são
      conteúdo, sempre opacos — nenhum deles passa pelo `FloatingSurface`.
- [ ] Motion §7 (sem confete) + Reduce Motion; dark §8 como shot adicional quando houver.
- [ ] Screenshots all-done dia + noite para o gate do Paulo.

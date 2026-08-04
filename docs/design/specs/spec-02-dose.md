# Spec 02 — Confirmação de dose + celebração em camadas

> Frida (Design Director) · 2026-07-20 · Spec 2 da fila do Direction Pack v1 (§5).
> Referências: protótipo s8 ("Confirmar dose"), `MedicationCalendar/index.tsx` (estado
> atual), ADR 0007 (anti-punição recalibrada — a espinha desta spec), Direction Pack §3.4
> (régua de celebração), `native-ios-liquid-glass.md` (formSheet), modelo Medisafe (M7).
> Gate final: screenshot aprovado pelo Paulo antes do merge.
>
> **Estreias desta spec:** (1) a cor semântica `confirm` (teal) ganha corpo — hoje ela não
> aparece em NENHUMA superfície do app; (2) a régua de celebração em camadas vira UI.

## 1. Objetivo e métricas

Confirmar dose é O gesto de retenção do V1 (gate: ≥50% criam/confirmam lembrete; D30>10%).
O gesto precisa ser: **1 toque, resposta emocional imediata, zero culpa no caminho triste**.
Mecânica de celebração do Duolingo, tom do Finch — nunca a mecânica de culpa (ADR 0007).

## 2. Entry points (todos convergem na mesma superfície)

1. **Hoje** — card de dose pendente com pílula compacta "Confirmar" (protótipo s7).
2. **Push** — "O Thor tem dose às 18:00 💊" (1ª pessoa do Nino, fato + ação) → deep link.
3. **Agenda de medicação** — item da lista do dia.

Todos abrem o **sheet de dose focado** (§3). A agenda continua existindo como visão de
gestão (§6); a decisão de dar/adiar acontece SEMPRE na superfície focada — uma dose por
vez, sem competição visual.

## 3. Sheet de dose focado (formSheet nativo)

`presentation: formSheet` + detents (receita do repo: `fitToContents` com sizing explícito
+ grabber). Material do sistema — **sem GlassView dentro** (regra do mapa §4 do pack).

```
[grabber]
[chip de contexto: ● Lembrete ativo · 18:00  (pêssego suave `peach-soft`, proposta §7; pulso lento)]
[card do remédio (sólido, radius 22, borderCurve continuous):
   ícone-tile 78pt (pílula, tint laranja suave)
   nome 22 Quicksand bold ("Apoquel 16mg")
   dose · instrução 15 Nunito ink-soft ("1 comprimido · com comida")
   divisor hairline
   2 colunas: horário (18:00) | tratamento (Coceira)]
[espaço flexível]
[CTA TEAL gigante: ✓ "Já dei pro Thor"  — pill full-width, py 20, texto 22 bold grafite,
   gradiente confirm-gradient-start→confirm, boxShadow teal suave]
[secundário branco/outline: "Adiar 30 min"]
[texto-botão ghost ink-soft: "Não rolou hoje"]
[rodapé 12 ink-soft centrado: "Sem pressa e sem culpa: o lembrete fica
   aqui gentilmente até você confirmar. 💛"]
```

> **DECISÃO DE DESENHO, marcada (correção 2026-07-22 — #312).** O texto do CTA estava em **20**,
> que não existe na escala fechada (28/22/17/15/12). A correção mecânica seria descer para 17 — e
> foi o que eu fiz primeiro, **em silêncio, dentro de um commit que dizia só "corrigir escala"**.
> Isso é decisão de desenho disfarçada de conserto: 17 é o corpo de botão comum, e esta tela pede
> um CTA *gigante*, que é a razão de o número original ser grande. **Subo para 22** (o degrau
> válido acima) e registro aqui em vez de deixar passar. *Achado do Sherlock; é a minha própria
> cerca "colher não é inventar" pegando a mim pela terceira vez — decisão tomada dentro de tarefa
> mecânica é a que mais escapa, porque ninguém revisa um conserto.*

### Decisões
- **Teal é a cor de confirmar saúde** — nunca laranja (laranja = ação de funil/navegação
  primária; teal = "cuidado registrado"). É a estreia da regra endossada em 2026-07-20.
- **"Adiar 30 min"** reagenda o lembrete (modelo Medisafe de lembrete persistente) —
  1 toque, sem picker no caminho rápido.
- **"Não rolou hoje"** substitui o "Esqueci/missed" seco: registro honesto (o dado médico
  importa) com rótulo sem autoacusação. Fica como texto-botão — acessível, não escondido,
  mas nunca competindo com o confirmar.

## 4. Pós-confirmação — celebração em camadas (ADR 0007 na prática)

O conteúdo do sheet FAZ SWAP para o estado de celebração (sem navegar). Camada conforme o
marco — **divergência deliberada do protótipo s8**, que joga confete em toda dose; se tudo
comemora, nada comemora:

| Camada | Gatilho | O que acontece |
|---|---|---|
| **Micro** (toda dose) | Dose comum confirmada | Nino `celebrating` (asset real) com bounce 2 pulos + "Boa! O Thor agradece 💚" + linha factual ("Dose das 18:00 confirmada às 18:02") + haptic Success (JÁ EXISTE pós-persist — manter exatamente: celebrar só depois de persistir) |
| **Média** | Última dose do dia (tudo em dia) · 7 dias de cuidado completo | Micro + confete once-through ~2s (cores dos tokens) + copy do marco ("Semana inteira de cuidado — o Thor tá em boas mãos 🌱") |
| **Milestone** | Tratamento concluído · 30 dias de medicação em dia | Tela cheia (fora do sheet): confete + Nino + stats do tratamento + **card compartilhável** (hook de aquisição) — anatomia herdada da spec 01 (disco+glow) |

Saídas do estado de celebração: **"Voltar pra Hoje"** (pill laranja — único laranja da
superfície, fecha o sheet) + **"desfazer"** (texto-botão — recuperação de erro sem fricção,
volta a dose pra pending). Sem auto-dismiss: o tutor fecha quando quiser.

## 5. Caminho triste — anti-punição aplicada (ADR 0007 §1-2)

- "Não rolou hoje" → registro `missed` + copy: **"Tudo bem — registrado. A gente tenta de
  novo na próxima. 💛"** com Nino em `resting` (neutro; NUNCA triste/decepcionado).
- Status na agenda: `missed` em `ink-soft` neutro — **nunca vermelho, nunca ✗**.
  `destructive` fica reservado a erros de sistema, não a comportamento do tutor.
- Dose atrasada (pendente + horário passado): saliência SEM teto e pet-cêntrica — chip do
  card vira âmbar/pêssego forte ("esperando desde 18:00"), lembrete persiste — mas o
  mascote no máximo `concerned` (preocupado com o pet), zero culpa verbal.
- **Sem streak visível de doses.** O progresso aparece como "dias de cuidado" na quest de
  evolução do Nino (pack §3.5) — mecânica de celebração do Duolingo sem a ansiedade da
  chama: perder um dia PAUSA, nunca zera nem mostra perda.

## 6. Agenda de medicação (ajustes de hierarquia, mesmo PR)

- Botão "Dei" nos cards → **teal `confirm`** (hoje usa o Button default/primary).
- "Não rolou" → ghost.
- Status: `given` = teal/menta com ✓ · `missed` = neutro · `pending` futuro = ink-soft.
- "Tratamento concluído" (já existe em `text-success`) vira gatilho do milestone §4.
- Empty state do dia ("Nenhuma dose hoje") segue o padrão EmptyState da spec 03 (fila) —
  não bloquear esta spec por isso.

## 7. Tokens novos propostos (mesma disciplina da #229)

| Token (PROPOSTA) | Valor | Uso |
|---|---|---|
| `confirm-gradient-start` | `#86CFBD` | Par do gradiente do CTA teal (com `confirm #6BBBA7`), espelho do `primary-gradient-start` |
| `peach-soft` | `#FBEADF` | Superfície suave pêssego — chip de lembrete ativo (§3) e tile do ícone de medicação; é o pêssego-superfície do protótipo (s7/s8) que hoje não tem token |

(Âmbar de "atrasado": usar `brand-peach`/`primary` em chip — sem token novo por ora.)

## 8. Motion e haptics

- Swap sheet→celebração: fade+scale 250ms; bounce do Nino: 2 ciclos de spring, para sozinho.
- Confete (média/milestone): once-through, mesmas partículas da spec 01 — **componente de
  confete único reutilizado**, não duas implementações.
- Haptic: Success uma vez, pós-persist (padrão atual). Adiar/não-rolou: sem haptic de
  "erro" — no máximo impacto leve neutro no adiar.
- Reduce Motion: sem confete/bounce; celebração vira card estático com o mesmo copy.

## 9. Cercas

- Sem glass dentro do sheet; celebração 100% sólida (núcleo emocional).
- Sem som no V1 (mesma decisão da spec 01).
- Warm-up de permissão de notificação é o #233/M22 — fora daqui.
- Quest de evolução/energia do Nino (pack §3.5) é superfície própria — esta spec só
  DISPARA os gatilhos de camada, não desenha a tela de evolução.

## 10. Critérios de aceite

- [ ] Sheet de dose focado (formSheet) com anatomia §3; teal `confirm` como CTA — primeira
      superfície do app com a cor semântica de confirmação.
- [ ] Celebração em camadas conforme §4: micro sem confete; confete só média/milestone;
      "desfazer" presente; sem auto-dismiss.
- [ ] Caminho triste conforme §5: zero vermelho/✗/culpa; copy neutra-acolhedora; `missed`
      registrado normalmente.
- [ ] Agenda com hierarquia §6 (Dei em teal, status recoloridos).
- [ ] Tokens `confirm-gradient-start` e `peach-soft` adicionados em `tokens.js`
      (comentário citando esta spec) — nada de hex cru nos componentes.
- [ ] Haptic só pós-persist (comportamento atual preservado); Reduce Motion respeitado.
- [ ] Screenshots (sheet, micro-celebração, caminho triste) para o gate do Paulo.

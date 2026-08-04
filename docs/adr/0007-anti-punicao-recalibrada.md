# 7. Anti-punição recalibrada (tom gentil sempre · saliência médica pet-cêntrica sem teto)

Data: 2026-07-20
Status: Aceito

## Contexto

O princípio "anti-punição" (modelo Finch, brief §II/M24) era citado como "ADR 0007" em roles,
issues e notas do canvas, mas nunca tinha sido formalizado em `docs/adr/` (catch do Direction
Pack v1, `docs/design/direction-pack-v1.md` §6). Este ADR o formaliza — e o recalibra, porque
o Nino tem uma tensão que os apps de referência não têm:

- **Finch** (nunca punir) é o piso de tom validado: pular dia → nada acontece, sem streak
  quebrado, acolhimento na volta. Trade-off documentado: baixa accountability.
- **Duolingo** (guilt teatral: sad Duo, widget derretendo, meta-guilt) prova que pressão
  emocional retém (+7-8% streak retention), mas virou passivo de marca que eles mesmos
  satirizam. É o anti-modelo.
- **Nino é app de saúde**: uma dose atrasada tem consequência clínica real para o pet.
  Silêncio absoluto (Finch puro) falha com o pet; culpa (Duolingo) falha com o tutor.

Evidências: `docs/research/mascot-teardown-duolingo-finch.md` (Pesquisador, 2026-07-20).

## Decisão

Três regras, nesta ordem de precedência:

1. **Tom gentil SEMPRE.** Nenhuma superfície do app pune o tutor. Proibido: mascote
   sofrendo por inatividade do tutor (sad-Duo em qualquer forma — widget, notificação,
   estado); streak quebrado com X vermelho/contador zerado em destaque punitivo; guilt-trip
   em copy ("essas notificações não estão funcionando…"); punição visível DO mascote (fome,
   sujeira, doença do mascote — Tamagotchi dark). Falha do tutor → nada acontece; evolução
   pausa (`paused`), nunca regride; na volta, acolhimento.

2. **Saliência médica sem teto — sempre pet-cêntrica.** Urgência clínica real (dose
   atrasada, vacina vencendo, peso fora da curva) pode e deve ser tão saliente quanto a
   gravidade pedir — cor, posição, persistência do lembrete, repetição. O que muda é a
   **direção**: sempre fato objetivo + 1 ação, dirigidos ao pet ("A dose do Thor está
   esperando 💊 · Confirmar"), nunca julgamento do tutor ("Você esqueceu de novo"). A
   personificação permitida é o mascote **preocupado COM o pet** (estado `concerned`),
   nunca decepcionado com o tutor.

3. **Apelo emocional honesto liberado.** Afeto triangulado via pet real é permitido e
   encorajado ("O Thor sentiu saudade 🧡", "Que bom te ver!") — desde que honesto: nunca
   inventar sofrimento que não existe, nunca chantagem condicional ("se você não voltar,
   X acontece com o mascote").

## Consequências

- ✅ Resolve a tensão saúde×gentileza: o limite sai da **saliência** (que a medicina pede)
  e fica no **tom** (que a marca exige).
- ✅ O mapa do mascote (Direction Pack v1 §3 — estados, celebração em camadas,
  notificações em 1ª pessoa) herda estas regras; §3.6 lista os anti-padrões operacionais.
- ⚠️ Copy de notificação/lembrete exige red-team de tom antes de escalar (par do red-team
  CFMV do Dr. Pet): a fronteira "fato pet-cêntrico" vs. "culpa implícita" é fácil de
  escorregar em escala.
- ➡️ Settings de intensidade de notificação (à la Duolingo Motivational/Friendly/
  Straightforward) ficam no radar como válvula DO USUÁRIO para a regra 2 — o tutor calibra
  a frequência, a marca nunca abandona a regra 1.

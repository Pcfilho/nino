# Spec 05 — Paywall com alma (preview do companheiro)

> Frida (Design Director) · 2026-07-21 · Spec da fila do Direction Pack v1 (§5; a spec 04
> Perfil-cartão foi supersedida pelo PR #237, aprovado no gate sem mudanças).
> Referências: tour build 7+ (`.context/tour-build7/11-paywall.png`), canon
> `docs/product/monetization.md` (soft paywall pós-valor · anual-first · SEM trial ·
> honesto anti-dark-pattern), `apps/mobile/CONTEXT.md` ("Preview de paywall": Arquétipos
> pré-gerados, custo zero), ADR 0007 §3 (apelo emocional honesto), nota
> `ref-27-principios` ("venda o sonho, não a feature"; paywall rate e conversion são 2 das
> 3 métricas que importam).
> Gate final: screenshot aprovado pelo Paulo antes do merge.

## 1. Diagnóstico (o que o tour mostrou)

A tela atual é a MELHOR do app em disciplina (hierarquia correta — só o card Anual tem
destaque; footer honesto com Restaurar/Termos/renovação; escape "Agora não" visível) e a
mais fraca em desejo: **zero mascote/marca**, um vão vazio de ~1/3 da tela entre os cards
de preço e o CTA, benefícios como lista de texto. Vendemos um companheiro vivo com uma
tela burocrática. Preservar a disciplina, injetar o sonho.

## 2. Anatomia (de cima pra baixo)

```
[X no topo-direita (mantém)]
[título 28 Quicksand: "Tudo pro {nome}" (fallback sem pet: "Tudo pro seu pet")]
[subtítulo 15/17: mantém a promessa atual (HD, set completo, Dr. Pet)]
[PREVIEW DO COMPANHEIRO — o vão vazio vira o palco:
   faixa horizontal ~160pt com os Arquétipos em estados/cenas
   (Nenis feliz · Bubu comemorando · Timtim de fantasia) — assets PRÉ-GERADOS,
   custo zero por usuário (canon CONTEXT.md); PNGs estáticos no V1, GIFs se já
   existirem; legenda 12 ink-soft: "O dia a dia com o seu pet dentro do app"]
[benefícios: mantém os 5 selos laranja atuais (batem com o canon)]
[cards de preço: mantém Mensal | Anual (destaque anual + economia ~50%) —
   agora SELECIONÁVEIS: tap marca o card (borda primary + check), Anual pré-selecionado]
[CTA único laranja: reflete a seleção — "Assinar Anual · R$ 119,90/ano"
   (gradiente primary-gradient-start→primary, texto grafite)]
["Agora não" texto-botão (mantém) · footer legal completo (mantém, intocável)]
```

## 3. Decisões

- **Preview = Arquétipos, nunca o pet do tutor** — gerar imagens do pet real para paywall
  custaria IA antes da receita; os Arquétipos são assets prontos e mostram o day-to-day
  ("venda o sonho"). Se o tutor já tem o cartoon herói, o preview PODE abrir com ele no
  primeiro slot (asset já pago) — os estados seguem sendo dos Arquétipos.
- **Apelo emocional honesto (ADR 0007 §3):** o preview mostra o que EXISTE no produto.
  Proibido: mascote triste implorando, FOMO falso ("só hoje"), timer. O paywall honesto é
  posicionamento (lição Cal AI, canon).
- **Seleção nos cards + CTA contextual**: o CTA nomeando o plano selecionado remove a
  ambiguidade de "Continuar" genérico e mantém 1 CTA laranja (regra vigente).
- **Estado "Em breve" (#196 pendente):** enquanto RevenueCat não ativa, o CTA desabilitado
  atual vira também honesto: "Em breve — estamos preparando a assinatura" no lugar do
  botão mudo. Sem fingir loja ativa.
- **Dois escapes (X + "Agora não") mantidos** — redundância a favor do usuário, não contra.
- **Sem glass** (canon: paywall server-driven/conversão = opaco). Sem token novo: preview
  usa fundos `muted`/`mint-soft` existentes.

## 4. Motion

Entrada dos slots do preview: fade+rise com stagger 80ms (uma vez). SEM autoplay de
carrossel; scroll horizontal manual com `pagingEnabled`. Reduce Motion → sem stagger.

## 5. Critérios de aceite

- [ ] Faixa de preview com ≥3 Arquétipos em estados/cenas (assets pré-gerados; caminho a
      combinar com o Pesquisador/pipeline — NENHUMA geração por usuário).
- [ ] Título com nome do pet; cards selecionáveis com Anual pré-selecionado; CTA contextual
      ao plano — único laranja da tela.
- [ ] Disciplina preservada: benefícios/selos, footer legal e escapes intactos.
- [ ] Nada de dark pattern novo (sem timer/FOMO/mascote implorando) — review de copy
      contra ADR 0007 §3.
- [ ] Screenshot para o gate do Paulo (estados: loja ativa e "Em breve").

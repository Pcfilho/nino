# S1 — Rive image data-binding (Nitro v2)

> ⏸ **ADIADO (ADR 0001, 2026-06-27):** rig Rive fora do V1 → S1 (que depende do S4) sai do M0.
> Mantido como referência pro norte futuro (X1).

**Objetivo:** validar se dá pra **trocar uma textura gerada por IA no mesh do rig em runtime**
(skin de IA dentro do rig animado) — o passo mais experimental. **Fazer depois do S4** (precisa de
um rig funcionando primeiro).

**Status:** 📄 plano de decisão + fallback. Sem código até o S4 entregar um rig.

## A pergunta
O retrato "uau" (S3) é gen-AI **estático, fora do rig**. O mascote animado (S4) é **paramétrico**
(cor/padrão/olhos). S1 pergunta: dá pra ir além e **pintar a textura do pet (IA) no mesh** do rig,
mantendo a animação?

## Os dois runtimes
- **`rive-react-native` (legacy):** cor/padrão/olhos via data binding + state machine → 🟢 (é o S4).
  **Não** tem image data binding no mesh (issues #363 / #401).
- **`@rive-app/react-native` (Nitro v2):** tem **Data Binding Images** (trocar imagem em runtime),
  mas é **imaturo**. É o que o S1 precisa testar.

## Restrição (reforça o anti-monstro)
O mesh exige **textura em UV/layout fixo** — uma skin arbitrária não "casa" no mesh. Ou seja, mesmo
com Nitro v2, a textura da IA tem que sair num **template fixo** (mesma UV do arquétipo). Isso
empurra o pipeline pra gerar a skin **no gabarito**, não livre.

## Fallback (se Nitro v2 não fechar)
- **Referenced assets + `assetLoader`** no runtime legacy (carrega imagem por código, sem mesh real).
- **dotLottie/Skottie com image slots** (cor+imagem em runtime; sem mesh/bones reais).
- Decisão segura: manter **retrato estático (S3) + rig paramétrico (S4)** no MVP e deixar skin-no-mesh
  para v2 (backlog **X1**).

## O que testar (quando chegar a hora)
1. instalar `@rive-app/react-native` (Nitro v2) num dev build;
2. carregar o arquétipo do S4 com uma **textura de teste em UV fixo**;
3. trocar a textura em runtime via Data Binding Images;
4. medir estabilidade (crashes/artefatos) e se a animação sobrevive à troca.

## Decide
Se **skin-de-IA-no-rig** entra no **MVP** ou fica em **v2 (X1)**. Default conservador: v2.

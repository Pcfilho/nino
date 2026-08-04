# S3 — Likeness do retrato (Nano Banana Pro)

**Status: ✅ VALIDADO em POC** (jun/2026; pipeline **v7** portado pra `apps/api` e mergeado — PR #1).
Likeness foi **excelente out-of-the-box** (frenchie brindle: raça, peito branco, focinho grisalho,
orelhas de morcego — tudo preservado). Robustez **5/5** em fotos ruins (rotada/borrada, meme com
humano+texto, gato siamês distante, yorkshire) → todas convergiram pro busto canônico com
fidelidade boa. Detalhes/gotchas: memória `nino-poc-foto-cartoon` + `.context/mascot-evolution/`.

## O pipeline v7 (o que vale hoje — 100% Gemini + cutout)

`apps/api/src/modules/generation/pipeline/`:

1. **Visão + guard** — `vision.ts`: **Gemini 2.5 Flash** (JSON mode) extrai o `petSchema`
   (espécie, raça aprox., cor, marcas, olhos…) + guard `petDetected/confidence` — trava geração
   se não achar pet (422 `pet_not_detected`), não inventa. _(Claude saiu da visão — decisão v4.)_
2. **Style-ref** — `styleref.ts`: anchor do "estilo Nino" **gerado no Nano Banana e embarcado**
   (base64, determinístico, $0/usuário). _(Substituiu o plano original "treinar estilo no
   Recraft" — S5 obsoleto.)_
3. **Retrato** — `pipeline.generator.ts`: **Nano Banana Pro** (`gemini-3-pro-image-preview`;
   preferir o id GA em prod) com foto + schema + style-ref.
4. **Cutout** — Recraft `removeBackground` (pós-processamento; mascara, não regenera → 0 drift).

**Custos medidos:** free try ≈ US$ 0,15 (visão 0,02 + retrato 0,13; pior caso 0,26 c/ retry) ·
set de 6 híbrido (Pro herói + Flash estados) ≈ **US$ 0,53/pet** — consistência identidade/estilo
entre estados **segurou** no POC. ⚠️ Nano Banana Pro exige **billing habilitado** (free tier = 429).

## O que ainda falta (o gate de verdade)

O POC prova o mecanismo em **n pequeno**. O gate do M1 (`nino-v1-scope.md` §6) exige medição formal:

- [ ] **Rubrica de likeness em escala:** ≥70% de resultado "uau" em fotos reais de **pior caso**,
      cobrindo mais raças/espécies (gatos!) — por foto: raça reconhecível, cor+marcas, olhos/orelha,
      estilo Nino, sem artefatos/monstro.
- [ ] **Consistência herói↔set re-validada em mais pets** (validada em 1 pet no POC) — condição do
      pipeline único de qualidade (`docs/product/monetization.md`).
- [ ] **% de gerações "compartilháveis"** estimada em volume (alimenta S6 #35 e o Go/No-Go do hook).

## Decidiu

O "uau" se sustenta e o custo fecha em POC → destravou o port pra produção (M3/M16). Se a rubrica
em escala falhar em alguma classe (ex.: gatos), testar alternativas (GPT Image 2, Seedream 5,
Imagen 4 Ultra) **antes** do lançamento do hook.

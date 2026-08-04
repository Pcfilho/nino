# Milestone 0 — De-risk (Spikes)

> Provar o que é arriscado **antes** de construir o app. Disciplina: liderar com spikes, não
> com features. Fonte: `docs/research/petshop-vet-crm.md` (Parte V.2). Status vivo abaixo
> (atualizado 2026-07-01, grilling de coesão).

## Status

| Spike | Pergunta que responde | Status |
|------|----------------------|--------|
| **S2** Pipeline assíncrono | foto→geração→resultado sem estourar timeout? | ✅ **concluído** — em produção em `apps/api` (PR #1); evolução vive no M16 (#38) |
| **S3** Likeness Nano Banana | o retrato preserva raça/identidade ("uau")? a que custo? | ✅ **POC validado** (pipeline v7, custo medido); falta **rubrica em escala** (≥70% "uau", multi-espécie) — #33 |
| **S5** Estilo Nino (Recraft) | style-reference de marca | 🚫 **obsoleto** — resolvido por style-anchor Gemini embarcado (ver S3); #36 fechado |
| **S6** Unit economics | custo/avatar × volume; rate-limit anti-abuso | 🟡 aberto (research) — números do POC já em `docs/product/monetization.md`; falta projeção de volume — #35 |
| **S4** Rig paramétrico Rive | cor/padrão/olhos data-bound + state machine em Expo? | ⏸ **adiado (ADR 0001)** — norte futuro, fora do M0 |
| **S1** Image-skin Nitro v2 | trocar textura de IA no mesh do rig em runtime? | ⏸ **adiado (ADR 0001)** — depende do S4; norte futuro |
| **S7** Widget home/lock | WidgetKit/Glance em Expo + imagem de estado do mascote | 🟡 aberto — só issue (#92), sem doc |
| **S8** Defaults de cuidado | protocolos por espécie × fase de vida (fontes veterinárias) | 🟡 aberto — só issue (#93), sem doc |

**Próximo de-risk real:** rubrica de likeness em escala (S3) + unit economics (S6) — são os
insumos do Go/No-Go do hook (M1).

## Pendências de insumo (não-código)

- **Fotos reais** do Nenis, Timtim (gatos) e Bubu (cão) — arquétipos (onboarding/paywall GIFs)
  e corpus do teste de likeness em gatos.
- Chaves **server-only** (`apps/api`, nunca `EXPO_PUBLIC_`): `GOOGLE_API_KEY` com **billing**
  (Nano Banana Pro não roda no free tier), Recraft (só removeBackground).
- Pendências de marca (não-código) = tasks O1–O3 (INPI, WHOIS, handles).

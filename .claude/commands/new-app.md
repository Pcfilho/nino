---
description: Cria um app novo no saas-factory a partir do _template (aciona o skill new-app).
---

Crie um app novo neste monorepo seguindo o skill `new-app` (`.claude/skills/new-app/SKILL.md`).

Pergunte ao usuário (se ele já não tiver dito): nome do app, slug e bundle id. Depois rode
`pnpm new` com essas respostas, rode `pnpm install`, e siga o checklist do skill — incluindo
preencher o `.env`, trocar a cor de marca com `makeTheme` e ajustar o `SYSTEM_PROMPT` da
feature de IA. Ao final, mostre o comando pra rodar o app: `pnpm --filter @app/<slug> dev`.

$ARGUMENTS

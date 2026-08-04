---
name: ship
description: Checklist de release do app — decidir entre OTA (eas update) e build de loja (eas build + submit), publicar web/API na EAS Hosting (expo export + eas deploy) e subir o store listing via EAS Metadata (eas metadata:push lendo store.config.json). Use ao publicar ou atualizar um app.
---

# Ship (release de um app)

## Decisão OTA vs build de loja

- **Só JS/TS mudou** (telas, lógica, strings) → **OTA** com `eas update`. Chega aos usuários
  em minutos, sem review. Precisa do módulo `updates` (`expo-updates`).
- **Código nativo / deps nativas mudaram** (novo plugin, lib com módulo nativo, bump de SDK)
  → **build novo** com `eas build` + `eas submit`.

## OTA update

```bash
eas update --branch production --message "fix: ..."
```

Garanta que o `runtimeVersion` do build instalado bate com o do update.

## Build de loja

```bash
eas build --platform ios       # ou android / all
eas submit --platform ios
```

Suba a `version` no `app.json` quando fizer sentido; deixe o `eas.json` fazer auto-increment
do build number no profile de produção.

## Web + API routes (EAS Hosting)

Se o app tem API routes (módulo `ai` / `web.output: server`) ou versão web:

```bash
expo export -p web      # gera bundle web + funções de servidor
eas deploy --prod       # publica na EAS Hosting (atualiza o EXPO_PUBLIC_API_ORIGIN)
```

## Store listing (EAS Metadata)

A ficha da App Store fica versionada em `store.config.json` (raiz). Edite e publique:

```bash
eas metadata:push       # valida e sobe o store.config.json p/ a App Store Connect
```

> **EAS Metadata é só Apple.** Para metadados da Google Play / geração de screenshots, aí sim
> use Fastlane (não vem no boilerplate — adicione só se precisar).

## Review da Apple — pontos de atenção

- Login social (Google/Apple) → a Apple **exige Sign in with Apple** (o módulo `auth` é só
  email/senha — ok).
- Paywall (`billing`): preço/termos visíveis e botão "Restaurar compras" presente.
- Conteúdo de IA (`ai`): nada que viole as guidelines; tenha como moderar se aplicável.

## Checklist

- [ ] `pnpm test` e `pnpm typecheck` limpos.
- [ ] `npx expo-doctor` limpo (app mobile) — pega deps nativas fora de linha, config plugin
      quebrado e outros problemas que só aparecem em build/device, antes de gastar o build da EAS.
- [ ] Env do EAS configurado (chaves dos módulos como secrets/vars do EAS).
- [ ] `version`/`runtimeVersion` corretos; OTA compatível com o build em produção.
- [ ] Se API/web: `expo export -p web` + `eas deploy` ok; `EXPO_PUBLIC_API_ORIGIN` atualizado.
- [ ] `store.config.json` preenchido (sem placeholders) e `eas metadata:push` validou.
- [ ] Ícone/splash reais (não os placeholders).

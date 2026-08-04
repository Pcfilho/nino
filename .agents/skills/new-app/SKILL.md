---
name: new-app
description: Fluxo completo de criar um app novo a partir do boilerplate (rodar o wizard `pnpm bootstrap`, escolher os módulos, preencher o `.env` e subir o dev server). Use quando o usuário quiser começar um app/experimento novo.
---

# Criar um app novo

O boilerplate é um **app Expo standalone**. Criar um app = clonar/abrir o repo e rodar o
**wizard de setup**, que copia os módulos escolhidos, ajusta a config, instala as deps e
**se autodestrói** (some `modules/`, `scripts/setup/`, o script `setup`, etc).

## 1. Instalar e rodar o wizard

```bash
pnpm install
pnpm bootstrap        # wizard interativo (@clack): pergunta nome + módulos
```

> ⚠️ É `pnpm bootstrap`, **não** `pnpm setup` — `setup` é um comando embutido do pnpm 11
> (configura o home dir) e ignora as flags do wizard.

Não-interativo (CI / scripts):

```bash
pnpm bootstrap --name "Meu App" --modules db,ai --yes
# flags: --name, --bundle, --modules a,b,c, --platforms, --yes
```

O wizard pergunta o **nome** (deriva `slug`, `scheme` e `bundle`
`com.seuusuario.<slug>`) e os **módulos**. Ele faz find/replace da identidade
(`app.json`, `src/app/index.tsx`, smoke flow do Maestro), aplica os arquivos de cada
módulo, faz merge no `package.json`/`app.json`, monta os providers e instala as deps.

> O setup só roda **uma vez** — depois `modules/` não existe mais. Para mudar de módulos
> depois, copie do histórico do boilerplate à mão.

## 2. Escolher os módulos

Todos opcionais (default marcado quando indicado):

- **db** — banco local Drizzle + SQLite (offline-first).
- **ai** — IA da Anthropic via **Expo API route** + camada `src/server/` (liga `web.output: server`).
- **auth** — Supabase (email/senha).
- **billing** — RevenueCat + paywall (entitlement `pro`).
- **forms** _(default)_ — React Hook Form + Zod.
- **rest** — cliente HTTP `ky` + React Query.
- **notifications** — `expo-notifications`.
- **monitoring** — Sentry.
- **updates** _(default)_ — OTA via `expo-updates`.

## 3. Preencher o `.env`

O wizard acrescenta as chaves dos módulos escolhidos ao `.env.example`. Copie pro `.env`:

```bash
cp .env.example .env
```

- **Sempre:** `EXPO_PUBLIC_POSTHOG_KEY` (vazio = analytics no-op local).
- **ai:** `ANTHROPIC_API_KEY` (**sem** `EXPO_PUBLIC_` — só servidor), `EXPO_PUBLIC_API_ORIGIN`.
- **auth:** `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- **billing:** `EXPO_PUBLIC_RC_IOS`, `EXPO_PUBLIC_RC_ANDROID`.
- **rest:** `EXPO_PUBLIC_API_BASE_URL`. **monitoring:** `EXPO_PUBLIC_SENTRY_DSN`. **updates:** `EAS_PROJECT_ID`.

> Tudo `EXPO_PUBLIC_*` entra no bundle do client. Segredo (ex: `ANTHROPIC_API_KEY`) **nunca**
> leva o prefixo — fica só no servidor (skill `api-route`).

## 4. Rodar

```bash
pnpm dev        # Expo dev server — i/a/w para iOS/Android/Web
```

## Checklist antes de considerar pronto

- [ ] `pnpm install` + `pnpm bootstrap` sem erro; `modules/` sumiu (autodestruct ok).
- [ ] `.env` preenchido com as chaves dos módulos escolhidos.
- [ ] App abre no `pnpm dev`; classes NativeWind aplicam.
- [ ] Se `auth`: login funciona contra o Supabase. Se `billing`: paywall lista os pacotes.
- [ ] Se `ai`: `app.json` tem `web.output: server`; geração responde.
- [ ] `pnpm test` passa; `pnpm typecheck` limpo.

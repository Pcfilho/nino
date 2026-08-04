---
name: api-route
description: Como adicionar um endpoint de backend como Expo API route (`pnpm gen api <Name>` cria `src/app/api/<name>+api.ts` + camada `src/server/modules/<name>/{schema,service,routes}.ts`), com segredos só no servidor, `web.output: server` e deploy via EAS Hosting. Use ao adicionar qualquer endpoint server-side.
---

# Criar uma API route (backend)

O backend roda como **Expo API route** (file-based, em `src/app/**+api.ts`), com a lógica numa
camada `src/server/`. Em produção vai pra **EAS Hosting** (`expo export -p web` + `eas deploy`).
Veja `src/app/api/ai+api.ts` + `src/server/modules/ai/*` como referência (vem com o módulo `ai`).

## 1. Gerar

```bash
pnpm gen api <Name>
```

Cria:

- `src/app/api/<name>+api.ts` — o endpoint (só re-exporta os handlers HTTP).
- `src/server/modules/<name>/<name>.schema.ts` — Zod do request + tipo da resposta.
- `src/server/modules/<name>/<name>.service.ts` — a lógica.
- `src/server/modules/<name>/<name>.routes.ts` — parse + validação + chama o service.

## 2. Padrão das camadas

```ts
// src/app/api/<name>+api.ts  — fino: só liga o método ao handler
import { <name>Routes } from '@/server/modules/<name>/<name>.routes';
export const POST = <name>Routes.POST;
```

```ts
// <name>.routes.ts — valida o body com o schema e delega ao service
import { parseBody } from '../../http/handler';
import { json } from '../../http/respond';
import { <name>RequestSchema } from './<name>.schema';
import { handle<Name> } from './<name>.service';

export const <name>Routes = {
  async POST(req: Request): Promise<Response> {
    const parsed = await parseBody(req, <name>RequestSchema);
    if ('response' in parsed) return parsed.response; // 400/422 já formatado
    return json(await handle<Name>(parsed.data));
  },
};
```

Helpers compartilhados em `src/server/http/`: `parseBody(req, schema)` (parse + Zod),
`json(body, status?)` e `error(message, status?)`.

## 3. Regras

- **Pré-requisito:** API routes precisam de `web.output: server` no `app.json`. O módulo `ai`
  já liga isso; sem nenhum módulo de servidor, ajuste `expo.web.output` para `server`.
- **Segredos são server-only.** Leia com `serverEnv('MINHA_CHAVE')` (de `src/server/lib/env.ts`)
  ou `process.env.MINHA_CHAVE` **sem** o prefixo `EXPO_PUBLIC_`. Qualquer coisa importada por um
  `+api.ts` roda só no servidor — nunca entra no bundle do client. **Nunca** use `EXPO_PUBLIC_`
  para segredo (isso vaza no app). Defina os segredos como variáveis de ambiente do EAS Hosting.
- **Valide todo input** com Zod no `routes` (via `parseBody`) antes de chamar o `service`.
- O client chama via `fetch(`${EXPO_PUBLIC_API_ORIGIN}/api/<name>`, ...)` — de preferência
  encapsule num hook (como `useAI`) pra não repetir a URL.

## 4. Deploy (EAS Hosting)

```bash
expo export -p web      # gera o bundle web + as funções de servidor
eas deploy              # publica na EAS Hosting (use --prod p/ o domínio de produção)
```

A URL do deploy é o `EXPO_PUBLIC_API_ORIGIN` do app. Em dev, as rotas respondem direto no
`pnpm dev` (mesma origem).

## Checklist

- [ ] Gerado via `pnpm gen api`; `+api.ts` só re-exporta os handlers.
- [ ] Input validado com Zod no `routes`.
- [ ] Segredos via `serverEnv`/`process.env` sem `EXPO_PUBLIC_`.
- [ ] `app.json` com `web.output: server`.
- [ ] `pnpm typecheck` limpo; `expo export -p web` sem erro antes do `eas deploy`.

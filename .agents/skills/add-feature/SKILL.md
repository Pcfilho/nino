---
name: add-feature
description: O padrão canônico de adicionar uma feature no app gerado pelo boilerplate (gerar via `pnpm gen feature`, IA via useAI, gating com useBilling().isPro + redirect pro paywall, instrumentação com track(), UI de @/components/ui, texto via t()). Use ao adicionar qualquer recurso novo.
---

# Adicionar uma feature (padrão canônico)

Comece pelo gerador — ele já cria a estrutura nas convenções do projeto (alias `@/`,
NativeWind `className` + `cn`, `testID` kebab-case, strings pt-BR via `t()`):

```bash
pnpm gen feature <Name>     # = schema (Zod) + query (React Query) + screen
```

Gera `src/schemas/<name>.ts`, `src/hooks/queries/use<Name>.ts` e
`src/screens/<Name>/{index,components,hooks}`. Geradores avulsos quando precisar:
`pnpm gen screen|component|store|query|schema|repository|api <Name>`. Plugue a tela numa
rota em `src/app/` (Expo Router).

## 1. UI e texto

- Componentes de `@/components/ui` (`Button`, `Card`, `Text`, ...). Estilize com
  `className` (NativeWind) + `cn()`, **não** `StyleSheet`.
- Todo texto via `t()` (i18next), com as chaves em `src/i18n/resources.ts`. Nada hardcoded.
- `testID` kebab-case nos elementos interativos.

## 2. IA via `useAI` (módulo `ai`)

```tsx
import { useAI } from '@/hooks/useAI';

const { run, loading, text } = useAI();
const out = await run({
  system: 'Você responde em português brasileiro...',
  messages: [{ role: 'user', content: prompt }],
}); // string | null
```

`useAI` chama a **API route** `/api/ai` (skill `api-route`). A chave da Anthropic vive **só
no servidor** — o app nunca chama a Anthropic direto.

## 3. Gating de Pro (módulo `billing`)

```tsx
import { useBilling } from '@/billing/BillingProvider';
import { useRouter } from 'expo-router';

const { isPro } = useBilling();
const router = useRouter();

if (!isPro) { router.push('/paywall'); return; }
```

`isPro` vem do entitlement `pro` do RevenueCat. Gating no cliente é UX; o limite de verdade
(rate limit etc.) é no servidor, dentro da API route.

## 4. Instrumentar com `track`

```tsx
import { track } from '@/lib/analytics';

useEffect(() => { track('feature_aberta'); }, []);
track('ai_generation', { length: prompt.length });
```

`track(event, props?)` falha silenciosamente (no-op sem chave do PostHog). Use nomes de
evento consistentes pra comparar tração entre apps.

## Checklist

- [ ] Gerado via `pnpm gen feature` (ou os geradores avulsos).
- [ ] UI de `@/components/ui`; estilo com `className`/`cn`; texto via `t()`.
- [ ] Se IA: usa `useAI` (não chama a Anthropic direto).
- [ ] Se Pro: gating via `useBilling().isPro` + redirect pro `/paywall`.
- [ ] Eventos relevantes instrumentados com `track()`.
- [ ] Mensagens em português brasileiro.
- [ ] `pnpm typecheck` limpo.

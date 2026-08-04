# Clerk no apps/api — configuração operacional

O NestJS é um resource server: valida o Bearer globalmente e resolve `sub` para
`users.clerk_user_id`. `@Public()` torna a sessão opcional; um Bearer presente ainda é validado.

## Gate do Paulo

1. Criar a aplicação Nino no Clerk e separar instâncias de desenvolvimento e produção.
2. Preferencialmente copiar a **JWT public key PEM** para `CLERK_JWT_KEY` (verificação networkless).
   Como fallback, configurar `CLERK_SECRET_KEY`; o SDK consulta e cacheia o JWKS do Clerk.
3. Preencher `CLERK_AUTHORIZED_PARTIES` com os valores `azp` aceitos, separados por vírgula
   (origens do app/web efetivamente configuradas).
4. Entregar a publishable key à issue separada de wiring mobile; ela nunca é usada pelo API guard.
5. Armazenar valores server-side no Secret Manager/Cloud Run, nunca como `EXPO_PUBLIC_*`.

## Desenvolvimento local

Pode-se usar `CLERK_AUTH_DEV_BYPASS_TOKEN` junto de `CLERK_AUTH_DEV_USER_ID`. O cliente envia o
token como Bearer e o API faz JIT do usuário local. O par é obrigatório, o token exige ao menos
32 caracteres e qualquer bypass faz o boot falhar em `NODE_ENV=production`.

### Lado mobile (#192)

Sem `apps/mobile/.env` (só `.env.example`, sem `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`), o
`AuthProvider` caía sempre em `user: null` — QA local não conseguia ler/escrever `/pets` de
verdade mesmo com o bypass acima já funcionando via curl. `AuthProvider.tsx` agora lê o MESMO par
do lado mobile: `EXPO_PUBLIC_AUTH_DEV_BYPASS_TOKEN` + `EXPO_PUBLIC_AUTH_DEV_USER_ID` (preencha com
os mesmos valores configurados em `apps/api/.env`). Só ativa sem publishable key configurada e
dentro de um bundle `__DEV__` — nunca num build de release, mesmo que as envs vazassem pra lá por
engano.

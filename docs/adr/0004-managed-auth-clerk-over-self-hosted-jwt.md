# 4. Auth gerenciada (Clerk) em vez de JWT self-hosted

Data: 2026-06-28
Status: Aceito

## Contexto

A stack proposta tinha JWT self-hosted (`@nestjs/jwt` + Passport + rotação de refresh + OAuth2
Google). Hand-roll de auth = superfície de segurança grande e permanente (hash de senha, rotação de
refresh **com detecção de reuse**, revogação, fluxos de e-mail de verificação/reset, dança OAuth2,
rate-limit de login) — caro e arriscado p/ funda solo na semana 1. O app já tinha Supabase Auth
cabeado, mas a stack está migrando p/ Cloud SQL/GCP (largando Supabase no dado).

## Decisão

**Clerk** (identity gerenciada). Nest vira **resource server**: verifica o token de sessão de forma
**networkless** (`@clerk/backend verifyToken` + PEM) num guard global, com `@Public()` para o hook
anônimo. `users` local chaveado por `clerk_user_id`, sincronizado por **webhook (svix) + JIT upsert**
no 1º request. Token no mobile via `@clerk/expo` → `expo-secure-store`. **Refresh é responsabilidade
do provedor** (some a dor de rotação+reuse-detection).

**O authz NÃO é terceirizado:** a regra "é membro do pet?" vive no Postgres (ADR 0003). Clerk
**Organizations** entra só na v2 para o staff-da-clínica (convite/role), não como fonte de verdade do
acesso ao pet.

## Consequências

- ✅ Velocidade na semana 1 + superfície de segurança offloaded.
- ✅ Clerk Organizations pré-constrói o onboarding de clínica da v2.
- ⚠️ **Custo MAU** quando o hook viralizar (free 50k MRU desde fev/2026; depois ~$0.02/MRU). O hook
  anônimo gera **antes** do signup → window-shopper não conta MAU.
- ⚠️ **LGPD:** PII nos EUA — checar com jurídico; redact/sample o que sobe a traces.
- ⚠️ Lock-in de vendor; mitigado por `users` local + authz no DB (migrar = trocar verificação de token).

## Rejeitado

- **JWT self-hosted:** superfície de segurança cara p/ time solo.
- **Firebase/Identity Platform:** GCP-nativo e mais barato em escala, mas Expo precisa dev client
  (nativo) e orgs B2B você constrói. Plano B se custo MAU do Clerk doer.
- **Supabase Auth:** já cabeado, mas separa identidade do DB ao largar Supabase no dado.
- **Auth0:** caro, B2B pago, overkill.

## Atualização (2026-06-28, lean-research)

SDK Expo do Clerk mudou desde a decisão — usar a versão nova na implementação:
- Pacote renomeado **`@clerk/clerk-expo` → `@clerk/expo` v3 (Core 3 Signal API)**.
- **Google Sign-In nativo** (ASAuthorization no iOS, Credential Manager no Android) — sem browser-redirect.
- `<Show>` substitui `<SignedIn>`/`<SignedOut>`/`<Protect>`; hooks reativos no lugar de `setActive`
  (`signIn.finalize()`); `publishableKey` passado como **prop** no `<ClerkProvider>`.
- Requer **Expo SDK 53+** (estamos em 56 ✓) e **dev client** (não roda em Expo Go; app já tem
  `expo-dev-client` ✓). Decisão (Clerk managed, Nest resource-server) **inalterada**.

# RevenueCat webhook — runbook operacional

O backend trata o RevenueCat como fonte de verdade e mantém apenas um cache local do entitlement
`pro`. O endpoint público é `POST /billing/webhooks/revenuecat`; ele valida o valor integral do
header `Authorization` em tempo constante antes de aceitar o evento. Entregas repetidas são
idempotentes por `event.id`.

## Pré-requisitos de ativação (Paulo)

1. No app autenticado, configure o SDK RevenueCat com `appUserID` igual ao `user.id` do Clerk.
   Não use e-mail, UUID local Nino ou id anônimo: o webhook resolve esse valor contra
   `users.clerk_user_id`.
2. Gere um valor aleatório com pelo menos 16 caracteres, salve-o como o Secret Manager
   `REVENUECAT_WEBHOOK_AUTHORIZATION` e conceda à runtime service account o papel
   `roles/secretmanager.secretAccessor`.
3. No Cloud Run, configure a referência
   `SECRET_REVENUECAT_WEBHOOK_AUTHORIZATION=projects/$PROJECT/secrets/REVENUECAT_WEBHOOK_AUTHORIZATION/versions/latest`.
   O processo resolve a referência somente em memória; nunca grave o valor em `.env`, GitHub ou log.
4. No painel RevenueCat, cadastre `https://<api-publica>/billing/webhooks/revenuecat` e informe o
   mesmo valor **cru**, sem o prefixo `Bearer `, no campo **Authorization header**. Com `Bearer`,
   o endpoint responde `401` para toda entrega. O endpoint é deliberadamente público: sua
   autenticação é este segredo, não Clerk/App Check.

## Validação pós-configuração

1. Faça uma compra sandbox/restauração para uma conta Clerk de teste e confirme `200` no webhook.
2. Consulte `GET /billing/entitlement` com a sessão daquela conta: deve responder `isPro: true`.
3. Reenvie o mesmo evento pelo painel RevenueCat: o endpoint continua em `200`, mas há apenas uma
   linha em `revenuecat_events` para o `event_id`.
4. Simule expiração ou reembolso; a mesma consulta deve retornar `isPro: false` após a entrega.

Para a validação automatizada sem credenciais, execute
`pnpm --filter @nino/api test:e2e -- billing.e2e-spec.ts`. O teste sobe Postgres efêmero via
Testcontainers e cobre autorização inválida, compra, expiração, idempotência e a porta
`ENTITLEMENT_PORT` consumida por módulos como Dr. Pet.

## Incidente e rollback

- Se RevenueCat não alcançar o endpoint, mantenha o gate premium fechado: `isPro` retorna `false`
  sem um entitlement ativo e não expirado. Investigue a URL, o header e os logs redigidos do Cloud
  Run; não desabilite a verificação.
- Para rotacionar o segredo, atualize o Secret Manager e o campo do RevenueCat de forma coordenada,
  então faça rollout do Cloud Run. Como só um valor é aceito, programe uma janela curta de retry.
- Eventos de usuário desconhecido não são marcados como entregues nem concedem acesso; depois de
  corrigir o `appUserID`, o mesmo evento pode ser reenviado com segurança.

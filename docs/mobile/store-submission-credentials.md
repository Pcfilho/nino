# Credenciais antes da submissão às lojas

O perfil EAS `production` continua destinado ao TestFlight enquanto usa a instância de
desenvolvimento do Clerk. Por convenção operacional, a submissão pública usa o perfil `store`:

```bash
eas build --platform ios --profile store
eas submit --platform ios --profile store
```

`store` define `APP_ENV=store`. Durante a resolução do Expo config, o build falha se a chave Clerk
estiver ausente/não começar com `pk_live_`, ou se as variáveis RevenueCat/PostHog estiverem
ausentes. Esses valores não ficam no `eas.json`: devem ser provisionados no environment
`production` da EAS.

> **Risco residual da esteira Apple:** um build criado com o perfil `production` e enviado ao App
> Store Connect pode ser promovido manualmente do TestFlight para revisão sem voltar ao EAS. O
> gate não consegue interceptar essa promoção; nenhum build do perfil `production` pode ser
> promovido para publicação no ASC.

## Checklist bloqueante

- [ ] Criar a instância **production** do Clerk com o domínio definitivo.
- [ ] Configurar `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_…` no environment `production` da EAS.
- [ ] Na mesma janela, publicar/confirmar a versão de produção no secret referenciado por
      `SECRET_CLERK_SECRET_KEY_REF` (trocar o ref somente se o recurso mudar) e publicar uma versão
      do secret `CLERK_AUTHORIZED_PARTIES` com os `azp` aceitos. Ambos são consumidos por
      `deploy-api.yml`; nenhum valor fica no GitHub. A versão habilitada de
      `CLERK_AUTHORIZED_PARTIES` precisa existir **antes** de habilitar o deploy, pois o Cloud Run
      recusa a revisão se o binding `:latest` não puder ser montado.
- [ ] Validar login e uma chamada autenticada app → API. Trocar só a publishable key quebra 100%
      das requisições autenticadas porque a API continuará validando tokens contra a instância dev.
- [ ] Confirmar no RevenueCat que `EXPO_PUBLIC_RC_IOS`/`EXPO_PUBLIC_RC_ANDROID` pertencem ao projeto
      de produção, entitlement `pro`, offerings e produtos reais das lojas.
- [ ] Confirmar que contratos, preços e produtos IAP estão aprovados no App Store Connect/Play
      Console; uma SDK key `appl_` não prova que o catálogo real está pronto.
- [ ] Provisionar no environment `production` da EAS as variáveis públicas esperadas pelo app:
      `EXPO_PUBLIC_RC_IOS`, `EXPO_PUBLIC_RC_ANDROID`, `EXPO_PUBLIC_POSTHOG_KEY` e
      `EXPO_PUBLIC_POSTHOG_HOST`.
- [ ] Confirmar `SENTRY_AUTH_TOKEN` como sensitive/secret e manter `SENTRY_ORG`, `SENTRY_PROJECT` e
      o DSN público no perfil de build.
- [ ] Conferir no Secret Manager versões habilitadas e IAM da runtime SA para `DATABASE_URL`,
      `GOOGLE_API_KEY`, `RECRAFT_API_KEY`, `POSTHOG_API_KEY`, `CLERK_SECRET_KEY`,
      `CLERK_AUTHORIZED_PARTIES`, `ANTHROPIC_API_KEY` e `REVENUECAT_WEBHOOK_AUTHORIZATION`.
- [ ] Confirmar que a key Google de produção usa a conta/projeto pago e que nenhum segredo
      server-side tem prefixo `EXPO_PUBLIC_`.
- [ ] Rodar
      `APP_ENV=store EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_invalid pnpm --dir apps/mobile exec expo config --type public`
      e observar o gate falhar; depois rodar o build `store` real e observar o gate passar.
- [ ] Fazer smoke test de login, geração, analytics, crash reporting, compra e restore no binário
      candidato antes de submeter.

## Estado observado em 2026-07-21

| Superfície | Credencial/configuração | Classificação | Estado observado |
| --- | --- | --- | --- |
| EAS `development` | variáveis remotas | dev | Nenhuma variável remota; localhost vem do `eas.json`. |
| EAS `preview` | Clerk `pk_test_`, RC iOS `appl_`, API Cloud Run | dev/TestFlight | Versionadas; origem do projeto RC não verificável pela key. |
| EAS `preview` | `SENTRY_AUTH_TOKEN` | preview | Única variável remota, valor não lido. |
| EAS `production` | Clerk `pk_test_`, RC iOS `appl_`, API Cloud Run | dev/TestFlight | Igual ao preview; não é perfil submetível à loja. |
| EAS `production` | `SENTRY_AUTH_TOKEN` | produção | Única variável remota, valor não lido. |
| EAS `store` | Clerk `pk_live_` | produção | **Ausente** no environment EAS; gate bloqueia o build. |
| EAS `store` | RC iOS/Android e PostHog | produção | **Ausentes** no environment EAS; provisionamento bloqueante. |
| GitHub environment | WIF, projeto, deploy/runtime SA e Cloud SQL | produção | Environment `production` **não existe** via API; deploy segue desabilitado. |
| GitHub variables | knobs e refs `SECRET_*_REF` | produção | Nenhuma variable configurada; workflow usa defaults/valores vazios e fica gated off. |
| `deploy-api.yml` | `DATABASE_URL` | produção | Binding nativo `DATABASE_URL:latest`; valor externo não lido. |
| `deploy-api.yml` | Google, Recraft, PostHog, Clerk, Anthropic, RevenueCat | produção | Somente refs `SECRET_*_REF`; nenhum valor no workflow. |
| `deploy-api.yml` | `CLERK_AUTHORIZED_PARTIES` | produção | Binding nativo versionado; secret externo ainda não verificado. |
| Secret Manager | `DATABASE_URL` | produção | **Não verificado**: credencial local do gcloud exige reauth. |
| Secret Manager | `GOOGLE_API_KEY`, `RECRAFT_API_KEY`, `POSTHOG_API_KEY` | produção | **Não verificado**: versões, projeto de origem e IAM pendentes. |
| Secret Manager | `CLERK_SECRET_KEY`, `CLERK_AUTHORIZED_PARTIES`, `ANTHROPIC_API_KEY` | produção | **Não verificado**: instância/provedor, `azp` e IAM pendentes. |
| Secret Manager | `REVENUECAT_WEBHOOK_AUTHORIZATION` | produção | **Não verificado**: versão e IAM pendentes. |
| Cloud Run `nino-api` | env/revisão efetivamente aplicada | produção | **Não verificado**: credencial local do gcloud exige reauth. |

## Auditoria sem expor valores

Liste apenas nomes, versões e bindings. Não cole conteúdo de segredo em issue, PR ou log:

```bash
eas env:list production
gcloud secrets list --project nino-500817
gcloud secrets versions list CLERK_SECRET_KEY --project nino-500817
gcloud run services describe nino-api --project nino-500817 --region southamerica-east1
```

O inventário externo precisa ser refeito imediatamente antes de cada submissão; o repositório só
consegue garantir nomes, referências e presença das credenciais públicas no gate, não a
proveniência dos valores nos portais.

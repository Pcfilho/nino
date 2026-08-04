# Nino web

Site público e estático do Nino, hospedável no plano gratuito da Vercel.

## Rotas legais

- `/legal/privacidade`: política de privacidade em português brasileiro.
- `/legal/assinatura`: redireciona para o EULA padrão oficial da Apple; não mantém termos
  autorais paralelos.

## Publicação

Configure o Root Directory do projeto Vercel como `apps/web`. O build de produção fica bloqueado
enquanto `LEGAL_CONTROLLER_NAME`, em `src/content/legal.ts`, mantiver o marcador pendente. Quando
o Paulo informar o nome legal completo, substitua somente o valor dessa constante e publique.

Antes do envio à App Store, confirme na conta do App Store Connect que o EULA padrão da Apple está
selecionado/aceito para o app. Se a conta exigir EULA customizado, uma página de termos volta ao
escopo.

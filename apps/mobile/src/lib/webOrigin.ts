// Origem única do site público do Nino — toda URL legal ou de compartilhamento hardcoded no app
// deriva DAQUI, nunca de uma string solta na tela. A ausência disso foi o defeito: consent.ts e
// Paywall/index.tsx cada um tinha seu próprio literal apontando pra `nino.app` — o domínio de
// OUTRA EMPRESA — por semanas, em duas telas, incluindo o consent LGPD (#544). Trocar de domínio
// no futuro tem que ser esta uma linha, não uma caça a strings pelo repo.
//
// `scripts/check-legal-share-domain.js` (rodado no `lint`) falha se qualquer URL em `src/` tiver
// host diferente deste — é a cerca que teria pego o #544 antes de chegar no device.
//
// NOTA: o domínio `nino.pet` ainda não está registrado nem tem deploy — decisão do dono
// (2026-07), mas registro/DNS/deploy são ações fora do escopo deste código. Até lá, estas URLs
// resolvem em 404, não no site de terceiro — o que já corrige a falha grave de #544.
export const NINO_WEB_ORIGIN = 'https://nino.pet';

// Path real hoje em `apps/web/src/app/legal/privacidade` — política de dados/privacidade
// completa (operadores, retenção, controlador). É o link certo pro consent LGPD da captura
// (`src/lib/consent.ts`): mesmo assunto, mesma exigência legal.
export const NINO_PRIVACY_POLICY_URL = `${NINO_WEB_ORIGIN}/legal/privacidade`;

// Path real hoje em `apps/web/src/app/legal/assinatura` — hoje redireciona pro EULA padrão da
// Apple (decisão registrada em `apps/web/tests/legal-pages.test.mjs`); usado pelo Paywall.
export const NINO_SUBSCRIPTION_TERMS_URL = `${NINO_WEB_ORIGIN}/legal/assinatura`;

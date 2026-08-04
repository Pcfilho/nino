import { NINO_PRIVACY_POLICY_URL } from './webOrigin';

// Versão do texto de consentimento (#116) — copy DRAFT pendente de aprovação do Paulo
// (produto/legal). Ao trocar o texto de `consent.*` em resources.ts, bump essa versão pra
// invalidar consentimentos antigos (o backend registra qual versão o tester aceitou).
export const CONSENT_POLICY_VERSION = 'draft-2026-07-19';

// Política de privacidade real (`apps/web/src/app/legal/privacidade`), nosso domínio (#544) —
// o domínio em si ainda não está registrado/deployado (ver `./webOrigin`), então isto resolve em
// 404 até lá, não mais no site de outra empresa.
export const CONSENT_POLICY_URL = NINO_PRIVACY_POLICY_URL;

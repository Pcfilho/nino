/**
 * Header que carrega o `anon_session_id` do device (Keychain/Keystore, `getAnonSessionId()`) em
 * toda chamada mobile→API (#403). É a única costura que amarra a sessão do tutor em três lugares
 * por um id só: funil no PostHog, tag no Sentry, campo de log no Cloud Run. Vive aqui (não
 * duplicado em cada lado) para que cliente e servidor nunca divirjam no nome do header — mesmo
 * padrão de `GENERATION_RETRY_AFTER_HEADER` (`./generation.ts`).
 */
export const ANON_SESSION_HEADER = 'x-anon-session-id';

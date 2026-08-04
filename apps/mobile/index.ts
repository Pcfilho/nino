// Entry customizado (#277) — substitui `expo-router/entry` direto no `main` do package.json.
// Sentry precisa iniciar ANTES de qualquer coisa (o alvo é crash de cold start, #276): por isso
// `require` pro entry do router, não `import` — import é hoisted e rodaria o app inteiro antes
// desta linha, exatamente o oposto do que este arquivo existe pra garantir.
import * as Sentry from '@sentry/react-native';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    // Free tier, foco em crash-first (#277) — sem tracing de performance por padrão (consome
    // quota separada); liga tracesSampleRate/tracesSampler depois se fizer sentido custear.
    enableAutoSessionTracking: true,
  });
}

// App Check usa módulo nativo e precisa estar pronto antes das mutações protegidas. A chamada
// também é lazy/memoizada em getAppCheckToken(), então uma geração disparada durante o cold start
// aguarda a mesma inicialização. Web fica fora: App Attest/DeviceCheck são providers nativos.
// Os requires ficam depois de Sentry.init de propósito: crash no bootstrap do módulo nativo
// também precisa ser capturado pelo Sentry (#277).
const { Platform } = require('react-native') as typeof import('react-native');
if (Platform.OS !== 'web') {
  try {
    const { initializeNinoAppCheck } = require('@/lib/appCheck') as typeof import('@/lib/appCheck');
    void initializeNinoAppCheck().catch(() => undefined);
  } catch {
    // Um dev client antigo ou um build sem plist ainda precisa abrir. As mutações continuam
    // fail-closed: getAppCheckToken() tentará novamente e exporá o erro traduzido ao usuário.
  }
}

require('expo-router/entry');

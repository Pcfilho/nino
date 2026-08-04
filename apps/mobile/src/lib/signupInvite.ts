import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Recusa do convite de conta na casa anônima (#347, spec-06 §9.6).
 *
 * "Convite presente e RECUSÁVEL, sem pressão": recusa que só vale para a sessão corrente não é
 * recusa, é adiamento — o cartão volta inteiro na próxima abertura e o convite vira insistência.
 * Por isso a dispensa é persistida no device.
 *
 * O que ela NÃO faz: sumir com o convite para sempre. Quem dispensa o cartão continua com o
 * link discreto de criar conta na casa (`anon-home-signup-link`). A lei do §9.5 vale nos dois
 * sentidos: nunca a única porta é para a frente, e nunca a porta some.
 *
 * Nenhuma função lança: falha de storage degrada para "convite aparece de novo", nunca para
 * tela quebrada.
 */

const DISMISSED_KEY = 'nino_signup_invite_dismissed_v1';

/** `true` quando o tutor já disse "agora não" ao cartão de convite neste device. */
export async function isSignupInviteDismissed(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DISMISSED_KEY)) === '1';
  } catch {
    return false;
  }
}

/** Registra a recusa. Idempotente. */
export async function dismissSignupInvite(): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_KEY, '1');
  } catch {
    // Best-effort: sem o registro o cartão reaparece, o que é degradação aceitável.
  }
}

/**
 * Devolve o convite ao estado inicial.
 *
 * TODO(#347): sem chamador de PRODUÇÃO hoje, e de propósito: o convite só existe para o anônimo,
 * e o app ainda não tem logout que devolva o tutor ao estado anônimo. Quem construir esse logout
 * chama isto (junto de `deleteAllCartoons`), senão a conta seguinte no mesmo aparelho herda uma
 * recusa que não é dela.
 */
export async function resetSignupInvite(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DISMISSED_KEY);
  } catch {
    // Idem.
  }
}

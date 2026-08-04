import { Redirect } from 'expo-router';

import { useAuth } from '@/auth/AuthProvider';
import { useAnonReturn, type AnonReturnDestination } from '@/hooks/useAnonReturn';

/**
 * #486 · "Esta rota exige sessão", num lugar só.
 *
 * O guard nasceu no `(tabs)/_layout` (#374) e foi copiado para `app/nino-interview` (#479),
 * idêntico linha a linha. O problema não era estética: **as cercas são por rota**, então mudar um
 * e esquecer o outro não deixava NENHUM teste vermelho. Duplicação que o gate não enxerga é a
 * pior, e este repo não tem CI para compensar.
 *
 * E os dois já provaram ser sensíveis a detalhe: o mutante `!auth.loading && !auth.user` →
 * `!auth.user` SOBREVIVEU no #374 até a cerca ser reforçada. Um refinamento desses aplicado num
 * lugar só era questão de tempo.
 *
 * ## Por que HOOK, e não um `<SessionGate>` que envolve a tela
 *
 * Porque um dos dois consumidores é um **Layout Route** do expo-router (`(tabs)/_layout`), que
 * hoje devolve `<NativeTabs>` na raiz. Envolvê-lo num componente extra mexe no contrato de layout
 * — o expo-router lê a árvore que o layout devolve para montar o navegador. O hook não toca nisso:
 * ele devolve uma DECISÃO, e cada rota renderiza como já renderizava.
 *
 * ## O que fica duplicado de propósito
 *
 * As duas linhas de `if` em cada rota. Isso não é a duplicação que doía: a DECISÃO (quando
 * esperar, quando expulsar, para onde) está num lugar só, e é ela que muda quando alguém refina o
 * guard. O que sobra é renderização, que é legitimamente diferente em cada rota — o layout devolve
 * tabs, a entrevista tem um segundo guard (o de pet, #485) logo abaixo.
 *
 * ## O que NÃO usa isto
 *
 * `app/index.tsx`. Ele tem os ramos `profile` e `orphaned`, que não são este guard — forçá-lo aqui
 * seria abstração sobre coisas diferentes, que é como se cria o próximo acoplamento errado. E essa
 * exclusão não depende de disciplina: `app-index.test.tsx` tem CINCO testes sobre o comportamento
 * de órfão ("autenticado sem pet MAS com cartoon no device", "espera a leitura do device antes de
 * decidir", etc.), então converter aquele arquivo para este hook quebra a suíte por construção.
 *
 * ## A prova de que a extração não afrouxou nada
 *
 * Medido em 2026-07-25, mutando ESTE arquivo e rodando as cercas das duas rotas juntas
 * (`tabs-shell-autenticado.test.tsx` + `entrevista-exige-sessao.test.tsx`, 20 testes):
 *
 * | mutação | resultado |
 * |---|---|
 * | `!auth.loading && !auth.user` → `!auth.user` | 2 falhas |
 * | remover o early-return de `auth.loading` | 2 falhas |
 * | `href: anon.destination` → `href: '/onboarding'` | 2 falhas |
 * | remover o early-return de `anon.resolving` | 2 falhas |
 * | `sessionGateFallback`: `null` → `<Redirect>` no caso `waiting` | **4 falhas** |
 *
 * **Duas** falhas por mutante, uma em cada rota — e é aí que está o ganho. Antes, cada mutação só
 * derrubava a cerca da rota mutada; agora não existe estado em que as duas discordem, porque não
 * existem duas. A última linha cobre o HELPER, e mata em dobro porque derruba "carregando não
 * expulsa" e "não pisca o welcome" nas duas rotas.
 */
export type SessionGate =
  /** Ainda não dá para decidir. A rota renderiza `null` — nem tela, nem redirecionamento. */
  | { status: 'waiting' }
  /**
   * Sem sessão: sai daqui, e o destino é o do `useAnonReturn` (#347), nunca `/onboarding` cravado.
   *
   * Tipado como `AnonReturnDestination`, não `string`, e a diferença tem prazo de validade
   * conhecido: `app.json` declara `experiments.typedRoutes: true`, mas os tipos de rota ainda não
   * são gerados neste checkout, então hoje `Href` degenera para `string` e QUALQUER coisa passa.
   * No dia em que alguém gerar os tipos, `string` deixaria de ser atribuível e isto viraria erro.
   * O union estreito custa zero agora e não quebra depois.
   */
  | { status: 'redirect'; href: AnonReturnDestination }
  /** Tem sessão. A rota segue. */
  | { status: 'allowed' };

export function useSessionGate(): SessionGate {
  const auth = useAuth();
  // O `enabled` do `useAnonReturn` desliga a varredura de disco (`listCartoons` faz um
  // `File.exists` por registro) para quem TEM sessão — e também DURANTE o carregamento dela, que
  // foi exatamente o mutante sobrevivente do #374. Quem tem sessão nunca vai para destino anônimo.
  const anonymous = !auth.loading && !auth.user;
  const anon = useAnonReturn(anonymous);

  // Sessão carregando não decide NADA. Sem esta linha, todo usuário com conta seria expulso em
  // todo cold start, no tick antes de o Clerk assentar.
  if (auth.loading) return { status: 'waiting' };
  if (!auth.user) {
    // Esperar a leitura do device: redirecionar antes dela assentar pisca o welcome e só depois
    // corrige a rota, que é a sensação de "o app me esqueceu" que a #347 existe para matar.
    if (anon.resolving) return { status: 'waiting' };
    return { status: 'redirect', href: anon.destination };
  }
  return { status: 'allowed' };
}

/**
 * O que a rota renderiza quando o portão não é `allowed`. Existe para que os dois consumidores não
 * reescrevam o par `null` / `<Redirect>` — que é onde uma divergência boba (um `push` no lugar do
 * `Redirect`, por exemplo) voltaria a caber.
 */
export function sessionGateFallback(gate: Exclude<SessionGate, { status: 'allowed' }>) {
  if (gate.status === 'waiting') return null;
  return <Redirect href={gate.href} />;
}

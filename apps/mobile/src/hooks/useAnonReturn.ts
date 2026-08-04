import { useEffect, useState } from 'react';

import { getLatestCartoon } from '@/lib/localCartoon';
import { getPendingGeneration } from '@/lib/pendingGeneration';

/**
 * Para onde vai o ANÔNIMO que abre o app (#347, spec-06 §9.6).
 *
 * O vazamento que isto fecha: `app/index.tsx` mandava todo mundo sem sessão para `/onboarding`.
 * Quem já passou pelo funil, tocou "agora não" e voltou no dia seguinte caía no welcome **como
 * se nunca tivesse estado ali**, e o único caminho que o app oferecia era gerar outro cartoon,
 * queimando cota de AQUISIÇÃO que é de gente nova (§10.6).
 *
 * Três destinos, e a precedência é decidida pelo CARTOON, não pelo job:
 *
 * 1. `/anon-home` sempre que há cartoon salvo no disco. É a casa anônima. Se ALÉM dele houver
 *    job em voo, quem empurra `/capture` é a própria casa, com `push` — assim a retomada
 *    acontece e o tutor mantém o caminho de volta para o cartoon que ele já tem.
 * 2. `/capture` quando há job em voo e NENHUM cartoon salvo. É a primeira geração, retomada:
 *    não existe casa para onde voltar, então a captura é a raiz legítima.
 * 3. `/onboarding` quando não há nada. Primeira visita segue intocada.
 *
 * ⚠️ Por que o cartoon vence o job em voo: o portão redireciona com `<Redirect>`, que REPLACE a
 * rota. Mandar direto para `/capture` faria dela a raiz da pilha, sem voltar e sem header. Se o
 * poll retomado falhasse, `useGenerationContinuity` (calado por lei, §9.3) daria `reset()` e o
 * tutor ficaria numa captura vazia, com o cartoon dele e a casa inteira INALCANÇÁVEIS até o
 * próximo cold start. Isso viola o §9.5: em nenhum momento a única porta pode ser para a frente.
 *
 * Nada disso muda a retomada em si, que continua sendo de ROTA e continua calada. Esta é a
 * resposta ao TODO que a #339 deixou aberto: o gancho `useGenerationContinuity` vive dentro de
 * `/capture`, junto do `useGeneration` cujo `resume`/`reset` ele consome. Içá-lo para cima da
 * árvore exigiria um provider de geração global só para isso e abriria a porta para dois polls
 * no mesmo job; em vez disso quem leva o tutor até a rota dona do gancho é a navegação.
 *
 * A leitura é assíncrona, então o portão espera (`resolving`) em vez de piscar o welcome antes
 * de corrigir a rota: um flash do funil é exatamente a sensação de "o app me esqueceu" que a
 * issue existe para matar.
 */

export type AnonReturnDestination = '/onboarding' | '/capture' | '/anon-home';

export interface AnonReturnState {
  /** `true` até a leitura do device assentar. Enquanto isso, não redirecione. */
  resolving: boolean;
  destination: AnonReturnDestination;
}

/**
 * A decisão, sem React. Existe separada do hook porque tem DOIS consumidores com necessidades
 * opostas: o portão pergunta uma vez, na montagem (é um `Redirect`, não tem gesto); a saída da
 * captura (#371) pergunta no MOMENTO DO TOQUE, e ali uma resposta cacheada mente — o disco muda
 * embaixo dela durante a sessão (o cartoon é salvo quando o reveal chega, o marcador de job em voo
 * nasce e morre). Quem lê no toque nunca vê estado velho.
 */
export async function resolveAnonReturnDestination(): Promise<AnonReturnDestination> {
  try {
    // O cartoon é lido PRIMEIRO porque ele é quem decide o destino (ver o aviso acima).
    // `getPendingGeneration` continua importando, mas quem age sobre ele é a casa.
    if (await getLatestCartoon()) return '/anon-home';
    if (await getPendingGeneration()) return '/capture';
    return '/onboarding';
  } catch {
    // Storage indisponível degrada para o funil normal, nunca para tela em branco.
    return '/onboarding';
  }
}

/**
 * @param enabled `false` pula a leitura do device por completo. O portão passa `false` para o
 * usuário AUTENTICADO: ele nunca vai para nenhum destino anônimo, e a varredura de `listCartoons`
 * (que faz um `File.exists` por registro) não tem por que rodar em todo cold start dele.
 */
export function useAnonReturn(enabled = true): AnonReturnState {
  const [state, setState] = useState<AnonReturnState>({
    resolving: true,
    destination: '/onboarding',
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void (async () => {
      const destination = await resolveAnonReturnDestination();
      if (!cancelled) setState({ resolving: false, destination });
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}

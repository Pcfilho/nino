import type { GenerationPetIdentity, SignupMiniSetResponse } from '@nino/shared';

import { API_ORIGIN, apiRequest } from './api';
import { getAnonSessionId } from './anonSession';
import { getLatestCartoon } from './localCartoon';

/**
 * O que o tutor trouxe da sessão anônima para dentro da conta recém-criada (#439).
 *
 * O problema que isto resolve: quem criava conta na casa anônima (#347) ficava autenticado e
 * SEM PET. No cold start seguinte o portão via `auth.user` + `profile.data == null` e o mandava
 * para o welcome — e não se curava sozinho, porque o CTA de signup da captura exige `!authUser`,
 * então o seed nunca mais era reativado. O tutor refazia o funil para sempre.
 *
 * Por que não bastava chamar o reclaim: ele amarra as GERAÇÕES à conta (`requestedBy`), que é o
 * que dá ao titular o direito de pedir a exclusão delas. Ele não cria pet, e não devolve a
 * identidade — a resposta é só contagem (`enqueued`/`alreadyEvaluated`/`reclaimed`).
 *
 * A identidade vem do caminho que já existe: o cartoon salvo no device (#339) guarda o `jobId`, e
 * o job carrega o que a vision mediu. Nada de endpoint novo, e nada de depender do
 * `useOnboardingStore` — ele é em memória e o cold start o apaga, que é a causa-raiz do buraco.
 */
export interface PostSignupClaim {
  /** Quantas gerações anônimas foram amarradas à conta. */
  reclaimed: number;
  /** O que a vision mediu na foto, ou `null` se não deu para recuperar. */
  identity: GenerationPetIdentity | null;
  /**
   * `true` = o presente de signup já foi decidido de vez (entregue antes, ou nunca vai sair por
   * este caminho). Quem chama não pode fazer uma SEGUNDA chamada a `signup-mini-set` quando isto
   * é `true` — é o marcador one-shot do servidor dizendo "não pergunte de novo" (#499, contrato
   * §6.1). `false` significa "o presente continua de pé", não "vai sair com certeza".
   */
  alreadyEvaluated: boolean;
}

const NO_GIFT_ON_FAILURE: SignupMiniSetResponse = { enqueued: 0, alreadyEvaluated: false, reclaimed: 0 };

/**
 * Amarra a sessão anônima à conta e devolve a avaliação INTEIRA do presente de signup — não só
 * `reclaimed`. **Nunca lança**: falhar aqui não pode derrubar o signup, que já aconteceu. O pior
 * caso é o tutor seguir com a conta e as gerações ainda soltas — recuperável numa próxima chamada,
 * porque o reclaim é idempotente (só alcança sessão ainda não reclamada), e a avaliação também é
 * segura de repetir (`enqueued: 0` não queima o marcador, #457).
 *
 * Falha de rede vira o mesmo formato de "presente continua de pé, nada mudou agora"
 * (`alreadyEvaluated: false`) — nunca `true`: uma falha de rede não pode se disfarçar de "acabou
 * para sempre" e fechar a porta que uma tentativa futura ainda pode abrir.
 */
export async function reclaimAnonymousSession(token: string): Promise<SignupMiniSetResponse> {
  try {
    const anonSessionId = await getAnonSessionId();
    return await apiRequest<SignupMiniSetResponse>('/onboarding/signup-mini-set', token, {
      method: 'POST',
      body: JSON.stringify({ anonSessionId }),
    });
  } catch {
    return NO_GIFT_ON_FAILURE;
  }
}

/**
 * A identidade medida na foto do último cartoon salvo neste device.
 *
 * `GET /generation/:id` é público e é o mesmo endpoint do poll do funil — não há endpoint novo
 * aqui. **Nunca lança**: sem identidade o pet simplesmente não é semeado agora, e o tutor fica na
 * casa com o cartoon dele, que é o estado anterior e não é quebrado.
 */
async function identityFromLatestCartoon(): Promise<GenerationPetIdentity | null> {
  try {
    const cartoon = await getLatestCartoon();
    if (!cartoon) return null;
    const response = await fetch(`${API_ORIGIN}/generation/${cartoon.jobId}`);
    if (!response.ok) return null;
    const job = (await response.json()) as { identity?: GenerationPetIdentity | null };
    return job.identity ?? null;
  } catch {
    return null;
  }
}

/**
 * O passo pós-signup inteiro, na ordem que importa.
 *
 * O reclaim vem PRIMEIRO e independe do resto: mesmo que a identidade não volte e nenhum pet
 * nasça, as gerações já ficam amarradas ao titular. É a mesma ordem que o servidor usa, e pelo
 * mesmo motivo (`onboarding.controller.ts`: amarrar não pode depender do que vem depois).
 *
 * Esta é a chamada que acontece ANTES do pet existir — quem chama (`usePostSignupClaim`) ainda vai
 * semear o pet a partir da `identity` devolvida aqui. Por isso `alreadyEvaluated` quase sempre
 * volta `false`: o presente de signup exige pet com avatar (contrato §6.1), e neste instante ainda
 * não há pet nenhum. É esperado, não um defeito — é o que abre espaço para a SEGUNDA chamada que
 * `usePostSignupClaim` faz depois do seed (#499).
 */
export async function claimAnonymousSession(token: string): Promise<PostSignupClaim> {
  const evaluation = await reclaimAnonymousSession(token);
  const identity = await identityFromLatestCartoon();
  return { reclaimed: evaluation.reclaimed, identity, alreadyEvaluated: evaluation.alreadyEvaluated };
}

import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { useSeedPetFromOnboarding } from '@/hooks/queries/useOnboarding';
import { trackWithSession } from '@/lib/analytics';
import { claimAnonymousSession, reclaimAnonymousSession } from '@/lib/postSignupClaim';
import { useOnboardingStore } from '@/stores/useOnboardingStore';

/**
 * O que fazer imediatamente depois de o tutor criar conta FORA do funil (#439).
 *
 * Dentro do funil isto não é preciso **como reconciliação**: `/capture` acabou de rodar a geração,
 * então a identidade da vision ainda está no `useOnboardingStore` e o seed de lá funciona. O que o
 * funil também precisa, e por outro motivo, é o RECLAIM — ele mora em `app/capture.tsx` desde a
 * #522, depois do seed (contrato §6.2). O buraco que ESTE hook fecha é a conta criada na
 * casa anônima (#347), numa sessão de RETORNO — ali o store está vazio, porque ele é memória pura
 * e o cold start o apagou. Era isso que deixava o tutor autenticado e SEM PET, e o portão o
 * mandava pro welcome em todo boot seguinte, sem se curar (o CTA de signup da captura exige
 * `!authUser`, então o seed nunca mais era reativado).
 *
 * A ordem é a mesma do servidor, e pelo mesmo motivo: amarrar as gerações à conta vem primeiro e
 * não depende do resto. Mesmo que a identidade não volte e nenhum pet nasça, o titular já ganhou o
 * direito de pedir a exclusão do que gerou.
 */
/**
 * `skipped` é o no-op da trava, e existe separado de `seeded` por um defeito medido: devolver o
 * último status memorizado fazia a segunda chamada relatar `'seeded'` de novo, e quem navega nesse
 * status navegava DUAS vezes — remount da entrevista no pico emocional do funil, com analytics de
 * montagem duplicada. Quem chama distingue "eu semeei" de "alguém já tinha semeado".
 */
export type PostSignupClaimStatus =
  | 'idle'
  | 'claiming'
  | 'seeded'
  | 'no_identity'
  | 'failed'
  | 'skipped';

export function usePostSignupClaim() {
  const { getToken } = useAuth();
  const setVisionIdentity = useOnboardingStore((state) => state.setVisionIdentity);
  const { seed } = useSeedPetFromOnboarding();
  const [status, setStatus] = useState<PostSignupClaimStatus>('idle');
  // Uma vez por montagem. O sinal de signup é global e pegajoso; um segundo disparo repetiria o
  // reclaim (inofensivo, é idempotente) e o seed (que já tem guarda própria de perfil existente),
  // mas gastaria duas viagens de rede à toa no momento mais sensível do funil.
  const claimedRef = useRef(false);

  const claim = useCallback(async (): Promise<PostSignupClaimStatus> => {
    if (claimedRef.current) return 'skipped';
    // A trava marca "em voo", e é DESFEITA quando a tentativa falha. Marcar falha como definitiva
    // queimaria a única chance da montagem por uma rede ruim de um segundo — e como esta tela é a
    // casa do tutor sem pet, ele voltaria aqui para sempre sem nunca tentar de novo.
    claimedRef.current = true;
    setStatus('claiming');

    const fail = (): PostSignupClaimStatus => {
      claimedRef.current = false;
      setStatus('failed');
      return 'failed';
    };

    const token = await getToken();
    if (!token) {
      // Sem token não há o que amarrar nem como semear. Não é erro do tutor e não vira tela de
      // erro: ele fica na casa com o cartoon dele, e o próximo boot tenta de novo.
      return fail();
    }

    // `claimAnonymousSession` promete não lançar, e cumpre hoje. O try existe porque a promessa é
    // de OUTRO módulo: se algum dia ela quebrar, uma rejeição solta aqui vira unhandled rejection
    // dentro do efeito de reconciliação, e não o estado `failed` que o resto do fluxo entende.
    let claimed: Awaited<ReturnType<typeof claimAnonymousSession>>;
    try {
      claimed = await claimAnonymousSession(token);
    } catch {
      return fail();
    }
    const { reclaimed, identity, alreadyEvaluated } = claimed;
    trackWithSession('post_signup_claim', {
      reclaimed,
      has_identity: identity !== null,
    });

    if (!identity) {
      // Sem identidade não dá para semear: `species` é o único requisito duro do seed, e ela é
      // MEDIDA na foto, nunca perguntada. Estado declarado em vez de erro — quem chama decide o
      // que mostrar, e o certo hoje é não mostrar nada.
      setStatus('no_identity');
      return 'no_identity';
    }

    // A espécie vai DIRETO para o seed, não pelo store, e isso é a correção de um defeito medido:
    // `seed` fecha sobre `species` lido no RENDER, então escrever no store e chamar o seed no
    // mesmo ciclo pegava o valor VELHO (`null`) e estourava `missing_species` — o pet nunca
    // nascia, com 32 testes verdes. Passando por parâmetro, o acoplamento temporal deixa de
    // existir em vez de virar uma regra de ordenação que alguém precisa lembrar.
    //
    // O NOME não viaja de propósito. Ele viria do `useOnboardingStore`, que não é limpo entre
    // gerações (`reset()` não tem chamador em produção): o tutor que nomeou o pet A e depois gerou
    // o pet B pelo ramo "de outro pet" (#347) semearia o gato com o nome do cachorro. Sem nome, o
    // pet nasce com o fallback e a entrevista do Nino (#346) pergunta — que é exatamente o caso
    // que ela foi feita para atender.
    setVisionIdentity(identity);
    try {
      await seed({ species: identity.species });
    } catch {
      // O seed já é idempotente (sai cedo se o perfil existe). Falhar aqui é rede ou sessão: o
      // tutor continua na casa, com o cartoon, e sem tela vermelha.
      return fail();
    }

    // #499: a SEGUNDA chamada — o gatilho que faltava. A primeira (dentro de
    // `claimAnonymousSession`, acima) rodou ANTES de o pet existir e quase sempre voltou
    // `enqueued: 0, alreadyEvaluated: false`: o presente de signup exige pet com avatar
    // (contrato §6.1), e não havia pet nenhum ainda. O `seed` que acabou de rodar É o que cria
    // esse pet — e `POST /pets` adota o retrato reclamado nele mesmo (§6.2) — então só AGORA a
    // avaliação do presente enxerga um pet elegível.
    //
    // `alreadyEvaluated: true` do primeiro round encerra o assunto para sempre (contrato: "não
    // chame mais") — pular a segunda chamada aqui é o que impede o laço que a #494 avisa contra,
    // não uma economia de rede. Uma tentativa por gatilho: esta função só chega até aqui uma vez
    // por montagem (`claimedRef`), então não há retry escondido.
    if (!alreadyEvaluated) {
      // `reclaimAnonymousSession` promete não lançar, e cumpre hoje — mesma cautela do try lá em
      // cima: o pet JÁ NASCEU neste ponto, e uma rejeição solta aqui não pode transformar um seed
      // que deu certo em `failed`.
      try {
        const evaluation = await reclaimAnonymousSession(token);
        trackWithSession('post_signup_gift_evaluated', {
          enqueued: evaluation.enqueued,
          already_evaluated: evaluation.alreadyEvaluated,
          reason: evaluation.reason ?? null,
        });
      } catch {
        // Melhor esforço: o pet já existe e já tem avatar. Uma próxima abertura do app com este
        // mesmo hook tenta de novo — não há necessidade de marcar falha aqui.
      }
    }

    setStatus('seeded');
    return 'seeded';
  }, [getToken, seed, setVisionIdentity]);

  return { claim, status };
}

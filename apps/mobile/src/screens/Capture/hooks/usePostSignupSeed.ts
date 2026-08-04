import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { useSeedPetFromOnboarding } from '@/hooks/queries/useOnboarding';
import { petProfileKeys } from '@/hooks/queries/usePetProfile';
import { trackWithSession } from '@/lib/analytics';
import { reclaimAnonymousSession } from '@/lib/postSignupClaim';
import { queryClient } from '@/lib/queryClient';

function petSeedFailureReason(error: unknown) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'unauthenticated' || error.code === 'missing_species')
  ) {
    return error.code;
  }
  return 'request_failed';
}

/**
 * Quanto o funil aceita esperar pelo reclaim antes de seguir para a entrevista. Não é o tempo da
 * chamada — é o tempo que o tutor fica parado no reveal por causa dela.
 */
const RECLAIM_NAVIGATION_BUDGET_MS = 4000;

/**
 * Amarra à conta recém-criada o que o tutor gerou enquanto era anônimo — e traz para a tela o
 * retrato que o servidor adota nessa mesma chamada (#522, contrato §6.2).
 *
 * Isto vivia só na casa anônima (#439), sob a justificativa de que "dentro do funil não é
 * preciso". Era meia-verdade: a IDENTIDADE o funil já tem no store, mas o RECLAIM não, e sem ele
 * as gerações do caminho padrão ficavam com `requested_by` nulo — sem dono. Duas consequências,
 * ambas medidas: o pet nascia sem retrato (o RG mostrava o mascote) e a varredura de retenção
 * apagava em 30 dias justamente o cartoon que o app prometeu guardar para pedir a conta.
 *
 * O `invalidate` não é zelo: `useCreatePetProfile` grava no cache — e no disco — o pet como o
 * `POST /pets` o devolveu, ou seja ANTES desta chamada existir. Sem invalidar, o servidor tem o
 * retrato e a tela continua mostrando o pet sem rosto até o próximo cold start.
 *
 * Nunca lança. Falhar aqui não pode derrubar o funil: o reclaim é idempotente dentro da janela de
 * 30 dias, então uma próxima chamada recupera.
 */
async function claimAnonymousGenerationsIntoAccount(
  getToken: () => Promise<string | null>,
): Promise<void> {
  const token = await getToken().catch(() => null);
  if (!token) return;
  await reclaimAnonymousSession(token);
  // Sem `await`: a releitura do perfil não bloqueia a saída do funil, e quem a consome já está na
  // próxima tela quando ela chega.
  void queryClient.invalidateQueries({ queryKey: petProfileKeys.all() });
}

/**
 * O que acontece DEPOIS que o tutor cria conta dentro do funil: semear o pet com o que a vision
 * mediu, amarrar as gerações anônimas ao titular e só então sair para a entrevista.
 *
 * Mora num hook e não na tela porque nada disto é apresentação — é a sequência de rede que
 * transforma um anônimo com cartoon num titular com pet. A tela só precisa saber se o seed falhou,
 * para oferecer a recuperação.
 */
export function usePostSignupSeed(signedUp: boolean) {
  const { user: authUser, getToken } = useAuth();
  const { seed: seedPetFromOnboarding } = useSeedPetFromOnboarding();
  const [petSeedFailed, setPetSeedFailed] = useState(false);

  // Espera o finalize() do signup refletir em useAuth() (Clerk atualiza a sessão de forma
  // reativa, mas fora do ciclo de render corrente) antes de semear o perfil — chamar seed()
  // direto no callback de sucesso do sheet arriscaria pegar `user` ainda null (closure velha).
  // seedTriggeredRef (não state) evita repetir o seed a cada render sem precisar de um
  // setState síncrono dentro do efeito; `authUser` não-nulo já basta pra esconder o CTA de novo.
  const seedTriggeredRef = useRef(false);
  useEffect(() => {
    if (!signedUp || !authUser || seedTriggeredRef.current) return;
    seedTriggeredRef.current = true;
    setPetSeedFailed(false);
    // #341: os DOIS caminhos do passo do nome, respondeu e pulou, terminam no MESMO lugar. Pular
    // é um direito (§9.5, o campo nunca é gate), então quem pulou não pode levar tela vermelha
    // nem ser desviado pro formulário de 8 campos que a #346 acabou de matar: o seed cria o pet
    // com o nome de fallback e a entrevista do Nino recebe os dois iguais (e pergunta o nome a
    // quem chegar sem ele). Sobra pro catch só o que de fato quebrou: sessão, espécie, rede.
    void (async () => {
      let seeded = false;
      try {
        await seedPetFromOnboarding();
        seeded = true;
      } catch (error) {
        trackWithSession('pet_seed_failed', { reason: petSeedFailureReason(error) });
        setPetSeedFailed(true);
      }
      // #522: DEPOIS do seed, e mesmo com o seed falho — as duas metades são exigência do
      // contrato (`docs/backend/generation-funnel-contract.md` §6.2), por motivos diferentes:
      // depois porque o presente de signup só é avaliado se já existir pet com avatar; mesmo com
      // falha porque o que amarra as gerações ao titular não pode depender de o pet ter nascido.
      const reclaiming = claimAnonymousGenerationsIntoAccount(getToken);
      // A navegação espera esta chamada porque é ela que faz o servidor adotar o cartoon como
      // retrato — ir embora antes levaria o tutor à entrevista com o pet ainda sem rosto. Mas
      // espera com TETO: `apiRequest` não tem timeout e `fetch` pendurado em rede ruim não volta
      // nunca (#491). Sem o teto, o preço de melhorar o retrato seria prender o tutor no reveal,
      // sem spinner e sem saída, no pico emocional do funil — defeito pior que o que se conserta
      // aqui. Estourado o teto, o reclaim SEGUE em voo: ele não depende desta tela, e o
      // `invalidate` que vem depois dele acha o perfil na tela onde o tutor estiver.
      let budgetTimer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        reclaiming,
        new Promise((resolve) => {
          budgetTimer = setTimeout(resolve, RECLAIM_NAVIGATION_BUDGET_MS);
        }),
      ]);
      // `Promise.race` não cancela o perdedor: sem isto, o reclaim rápido (o caso normal) deixa um
      // timer de 4 s pendurado atrás de si a cada passagem pelo funil.
      clearTimeout(budgetTimer);
      if (seeded) router.replace('/nino-interview');
    })();
  }, [signedUp, authUser, seedPetFromOnboarding, getToken]);

  return { petSeedFailed };
}

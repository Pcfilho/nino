import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { useAuth } from '@/auth/AuthProvider';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { usePostSignupClaim } from '@/hooks/usePostSignupClaim';
import { AnonHomeScreen } from '@/screens/AnonHome';

// Casa anônima (#347, spec-06 §9.6). Rota de destino do portão `/` para quem já passou pelo
// funil e voltou SEM conta (`useAnonReturn`). Não é rota de tab: o anônimo ainda não tem pet
// cadastrado, e `(tabs)` é a casa de quem tem.
//
// O portão também manda para cá quem JÁ TEM CONTA e ainda não tem pet. Para esse tutor o convite
// de conta não faz sentido, e é a ROTA que resolve isso — não a tela. `AnonHomeScreen` continua sem
// tocar em `useAuth()` de propósito: é a cerca comportamental do "sem conta" que os testes desta
// casa protegem, e ela morre no dia em que a tela precisar de um ClerkProvider para renderizar.
//
// #439: e é aqui que o pet finalmente nasce para quem criou conta NESTA tela. O passo inteiro
// (amarrar a sessão anônima à conta + semear o pet com a identidade que a vision já mediu) mora em
// `usePostSignupClaim`, que precisa de auth — logo, mora na rota, não na tela.
export default function AnonHomeRoute() {
  const { user } = useAuth();
  // #371: `skipResume` chega só da SAÍDA da captura. Sem ele a casa empilharia `/capture` de volta
  // quando há job em voo, e o "Agora não" da captura não sairia de lugar nenhum.
  const { skipResume } = useLocalSearchParams<{ skipResume?: string | string[] }>();
  const { claim } = usePostSignupClaim();
  const profile = usePetProfile();

  const runClaim = useCallback(() => {
    void (async () => {
      const result = await claim();
      // Só o caminho em que ESTA chamada semeou navega. Sem identidade (vision nula, cartoon
      // apagado) ou com falha de rede, o tutor fica na casa com o cartoon dele: parado, nunca
      // quebrado — e o próximo boot tenta de novo, porque o portão reconhece "autenticado sem pet"
      // e manda para cá em vez do welcome.
      //
      // `skipped` também não navega, e essa distinção é o conserto de um defeito medido: as duas
      // portas (a reconciliação e o sinal de signup) podem disparar na mesma montagem, e quando a
      // segunda encontrava a trava fechada ela recebia o status memorizado `'seeded'` e navegava
      // de novo — remount da entrevista no pico emocional do funil, com analytics duplicada.
      if (result !== 'seeded') return;
      // A entrevista do Nino (#346) é o passo seguinte do funil e sabe lidar com pet sem nome —
      // ela pergunta o nome justamente a quem chegar sem ele. `replace`: a casa anônima não é
      // lugar para voltar depois de ter conta e pet.
      router.replace('/nino-interview');
    })();
  }, [claim]);

  // RECONCILIAÇÃO, e é ela que faz a promessa de "o próximo boot tenta de novo" ser verdade.
  //
  // O sinal de signup (`useSheetReturnStore`) é transiente: num cold start ele é `false`, então
  // nada o dispararia. E o tutor autenticado-sem-pet que cai aqui não tem como reproduzi-lo — o
  // convite de conta some para quem já tem conta, logo não há `/sign-up` para tocar. Sem este
  // efeito, uma única falha de rede no momento do signup prenderia o tutor para sempre, só que
  // numa tela mais bonita que o welcome.
  //
  // A condição é o estado, não o evento: autenticado, perfil RESOLVIDO COM SUCESSO e sem pet.
  //
  // ⚠️ `reconciledRef` NÃO é higiene: sem ele isto vira laço de rede quente, e o mecanismo foi
  // medido. Claim falha → `claimedRef` libera (para a próxima tentativa ser possível) →
  // `setStatus('failed')` re-renderiza → `seed` é objeto novo a cada render, então `claim` e
  // `runClaim` trocam de identidade → as deps deste efeito mudam → dispara de novo → para sempre.
  // As duas correções que o review pediu (reconciliar por estado, e não queimar a tentativa numa
  // falha) são perigosas JUNTAS, e este ref é o que as concilia. Tem cerca própria abaixo.
  //
  // `profile.error` entra na condição porque `isLoading` do React Query v5 é `isPending &&
  // isFetching`: uma query em ERRO satisfaz `!isLoading && !data`, e ali `seed` cairia no
  // `refetch` e, falhando ele também, criaria um pet — `POST /pets` não tem dedup por usuário.
  // Sem pet não é o mesmo que não sei se tem pet.
  const reconciledRef = useRef(false);
  useEffect(() => {
    if (!user || profile.isLoading || profile.error || profile.data) return;
    if (reconciledRef.current) return;
    reconciledRef.current = true;
    runClaim();
  }, [profile.data, profile.error, profile.isLoading, runClaim, user]);

  return (
    <AnonHomeScreen
      showSignupInvite={!user}
      resumePendingGeneration={skipResume !== '1'}
      onSignupCompleted={runClaim}
    />
  );
}

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { Button, EmptyState, Loading, NinoGuide, Screen } from '@/components/ui';
import { trackWithSession } from '@/lib/analytics';
import { getLatestCartoon, type LocalCartoon } from '@/lib/localCartoon';
import { getPendingGeneration } from '@/lib/pendingGeneration';
import { dismissSignupInvite, isSignupInviteDismissed } from '@/lib/signupInvite';
import { useShareCorridorExecutor } from '@/screens/Capture/components/useShareCorridorExecutor';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { CartoonShowcase } from './components/CartoonShowcase';
import { SignupInviteCard } from './components/SignupInviteCard';

/**
 * Casa anônima (#347, spec-06 §9.6) — a tela de quem VOLTA sem conta.
 *
 * O que ela existe para impedir: o tutor que tocou "agora não" reabria o app e caía no welcome,
 * como se nunca tivesse passado por ali; o único caminho oferecido era gerar outro cartoon,
 * queimando cota de AQUISIÇÃO que pertence a gente nova (§10.6). Aqui ele encontra o cartoon
 * dele e o Nino: o app reconhece que ele já passou pelo funil.
 *
 * Três leis desta tela, todas com decisão recusada por trás:
 *
 * 1. **Compartilhar e salvar continuam livres, sem conta** (§9.4 / §11.5). Os dois CTAs caem no
 *    MESMO `/share-format` do reveal, com o mesmo `ShareCard` e o mesmo watermark. Nenhum deles
 *    consulta sessão, entitlement ou paywall.
 * 2. **Gerar de novo NÃO exige conta** (§9.6, recusada explícita: seria pedágio no segundo
 *    momento de encanto). E não precisa de parâmetro nenhum para cair no balde certo: o
 *    servidor classifica pelo histórico da identidade e o `anonSessionId` é o mesmo.
 * 3. **O convite de conta é convite, não portão.** Cartão dispensável, dispensa persistida
 *    (`@/lib/signupInvite`), e um link discreto que fica para sempre: nem insistência, nem beco
 *    sem saída (§9.5).
 */
export interface AnonHomeScreenProps {
  /**
   * `false` esconde o convite de conta (cartão e link). Quem decide é a ROTA, que é onde o
   * `useAuth()` pode viver: o portão manda para cá também o tutor que JÁ criou conta aqui e ainda
   * não tem pet semeado (#439), e oferecer "criar conta" a ele seria o mesmo esquecimento que
   * esta tela existe para apagar, só que do outro lado.
   */
  showSignupInvite?: boolean;
  /**
   * `false` pula a retomada automática do job em voo nesta montagem (#371). Quem passa é a SAÍDA
   * da captura: sem isso, sair de `/capture` com job em voo cairia aqui e a casa empilharia
   * `/capture` de volta — o tutor toca "sair" e continua onde estava. O marcador segue no disco,
   * então nada de geração se perde: só esta chegada não age sobre ele.
   */
  resumePendingGeneration?: boolean;
  /**
   * Chamado quando o signup disparado DESTA tela se completa (#439). Quem passa é a rota: o passo
   * pós-signup (amarrar a sessão anônima à conta e semear o pet) precisa de `useAuth`, e esta tela
   * não toca em auth de propósito.
   */
  onSignupCompleted?: () => void;
}

export function AnonHomeScreen({
  showSignupInvite = true,
  resumePendingGeneration = true,
  onSignupCompleted,
}: AnonHomeScreenProps = {}) {
  const { t } = useTranslation();
  const [cartoon, setCartoon] = useState<LocalCartoon | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteDismissed, setInviteDismissed] = useState(true);
  const [signedUpHere, setSignedUpHere] = useState(false);
  const viewedRef = useRef(false);
  const resumedRef = useRef(false);
  const signUpCompleted = useSheetReturnStore((state) => state.signUpCompleted);
  const consumeSignUpCompletion = useSheetReturnStore((state) => state.consumeSignUpCompletion);
  const anotherCartoonAction = useSheetReturnStore((state) => state.anotherCartoonAction);
  const consumeAnotherCartoonAction = useSheetReturnStore((state) => state.consumeAnotherCartoonAction);
  const shareChoice = useSheetReturnStore((state) => state.shareChoice);
  const consumeShareChoice = useSheetReturnStore((state) => state.consumeShareChoiceAction);
  // #508: os `ShareCard` (com watermark) vivem AQUI, fora da tela, e não dentro do sheet
  // `/share-format` — mesmo mecanismo do reveal (`SingleReveal`). É o que permite executar
  // captureRef/Sharing/MediaLibrary DEPOIS que o sheet já fechou (a UIKit descarta uma
  // apresentação feita durante o dismiss de outra; ver `useShareCorridorExecutor`).
  const shareStoriesRef = useRef<View>(null);
  const shareFeedRef = useRef<View>(null);
  const shareExecutor = useShareCorridorExecutor({ stories: shareStoriesRef, feed: shareFeedRef });

  // FECHADO na #439 (era TODO desta tela): o signup feito daqui PASSOU a levar a algum lugar. O
  // que faltava não era coleta de nome — era a identidade da vision sobreviver entre sessões, e
  // ela não sobrevive: o `useOnboardingStore` é memória pura. A #439 a recupera do cartoon salvo
  // no device (o `jobId` leva ao job, o job carrega o que a vision mediu) e semeia o pet com ela.
  // Quem executa é a ROTA (`app/anon-home.tsx`), porque o passo precisa de `useAuth` e esta tela
  // não toca em auth — ver `onSignupCompleted`.

  // O sinal de signup é GLOBAL e pegajoso (`useSheetReturnStore`), e até esta tela existir a
  // `/capture` era a única rota que abria `/sign-up` — logo, a única que precisava consumi-lo.
  // Agora somos a segunda produtora, e deixar o flag de pé faria o próximo "Fazer outro" empilhar
  // uma `/capture` que lê signup velho, dispara o seed sem `species` e recebe o tutor com
  // `pet-seed-error`. Consumimos o que nós mesmos disparamos.
  //
  // ⚠️ POR FOCO, e não `useEffect`: quando a captura está empilhada por cima, quem tem que
  // consumir o flag é ELA (o seed pós-signup da #341 mora lá). Esta casa continua montada por
  // baixo, e um `useEffect` comum aqui roubaria o sinal dela numa corrida de montagem.
  useFocusEffect(
    useCallback(() => {
      if (!signUpCompleted) return;
      consumeSignUpCompletion();
      setSignedUpHere(true);
      trackWithSession('anon_home_signup_completed');
      // #439: a conta existe, mas o pet ainda não. Quem sabe amarrar a sessão anônima à conta e
      // semear o pet é a ROTA — este passo precisa de `useAuth`, e esta tela não toca em auth de
      // propósito (é a cerca do "sem conta" que os testes desta casa protegem).
      onSignupCompleted?.();
    }, [consumeSignUpCompletion, onSignupCompleted, signUpCompleted]),
  );

  // A leitura é por FOCO, não por montagem: o "Fazer outro" empilha `/capture` por cima desta
  // tela, que continua montada. Sem reler ao voltar, a casa mostraria o cartoon ANTIGO e o
  // compartilhar exportaria o `jobId` errado.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const [latest, dismissed] = await Promise.all([
          getLatestCartoon(),
          isSignupInviteDismissed(),
        ]);
        if (cancelled) return;
        setCartoon(latest);
        setInviteDismissed(dismissed);
        setLoading(false);
        // Uma vez por sessão de tela: voltar da captura não é uma visita nova.
        if (!viewedRef.current) {
          viewedRef.current = true;
          trackWithSession('anon_home_viewed', { has_cartoon: latest !== null });
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // #347: o sheet "Fazer outro" virou rota `/another-cartoon` e não aceita callback — a escolha
  // fica em `useSheetReturnStore.anotherCartoonAction` até a rota fechar (mesmo mecanismo do
  // `/permission-warmup`). Por FOCO, não por montagem: só depois que a captura empilhada por cima
  // devolve o foco a esta tela é que existe um "de volta" pra decidir a próxima navegação.
  useFocusEffect(
    useCallback(() => {
      if (!anotherCartoonAction) return;
      consumeAnotherCartoonAction();
      router.push('/capture');
    }, [anotherCartoonAction, consumeAnotherCartoonAction]),
  );

  // #508: a escolha do sheet `/share-format` fica em `useSheetReturnStore.shareChoice` até a rota
  // fechar. `executeShareChoice` fecha sobre `cartoon` (o `jobId` do card certo); a ref evita que
  // o efeito de foco abaixo capture um `cartoon` velho sem precisar listar tudo isso como
  // dependência — mesmo mecanismo do `shareRef` em `PetShareScreen`.
  const executeShareChoice = useCallback(
    (choice: ShareChoice) => {
      void shareExecutor.runFormat(choice.format, choice.intent, cartoon?.jobId ?? null);
    },
    [shareExecutor, cartoon],
  );
  const executeShareChoiceRef = useRef(executeShareChoice);
  useEffect(() => {
    executeShareChoiceRef.current = executeShareChoice;
  });
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      executeShareChoiceRef.current(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );

  // Job em voo + cartoon salvo: o portão manda para cá (e não direto para `/capture`) para que
  // o tutor mantenha o caminho de volta ao cartoon que ele já tem. A retomada em si continua
  // sendo de `/capture`, então é ela que empilhamos. `push`, nunca `replace`: é o `push` que
  // preserva a volta, e é a volta que cumpre o §9.5.
  useEffect(() => {
    if (resumedRef.current) return;
    resumedRef.current = true;
    if (!resumePendingGeneration) return;
    void (async () => {
      if (await getPendingGeneration()) router.push('/capture');
    })();
  }, [resumePendingGeneration]);

  const openShareFormat = useCallback(
    (intent: 'share' | 'save') => {
      if (!cartoon) return;
      trackWithSession('anon_home_share_opened', { intent, generation_job_id: cartoon.jobId });
      router.push({
        pathname: '/share-format',
        params: { portraitUrl: cartoon.uri, jobId: cartoon.jobId, intent },
      });
    },
    [cartoon],
  );

  const declineInvite = useCallback(() => {
    trackWithSession('anon_home_signup_declined');
    setInviteDismissed(true);
    void dismissSignupInvite();
  }, []);

  const acceptInvite = useCallback((origin: 'card' | 'link') => {
    trackWithSession('anon_home_signup_opened', { origin });
    router.push('/sign-up');
  }, []);

  // Mesmo shell nos dois ramos (`padroes-de-tela.md` §8 regra 2): trocar de casca quando o disco
  // responde é o que faz a tela pular no instante em que o cartoon aparece.
  if (loading) {
    return (
      <Screen variant="stage" testID="anon-home-loading" className="items-center justify-center">
        <Loading testID="anon-home-loading-indicator" size="large" />
      </Screen>
    );
  }

  return (
    // `stage` (`padroes-de-tela.md` §3): a casa anônima é funil, balde 4 — sem tabs, com a mesma
    // luz quente do reveal de onde o tutor veio. `p-0` porque a rolagem é minha: o conteúdo (Nino
    // + cartoon + convite) não cabe numa tela em aparelho pequeno.
    <Screen variant="stage" testID="anon-home-screen" className="gap-0 p-0">
      <ScrollView
        contentContainerClassName="gap-5 px-6 pb-10 pt-2"
        showsVerticalScrollIndicator={false}
      >
        {/* O link só EXISTE depois da recusa. Ele e o cartão dizem a mesma coisa, então mostrar
            os dois ao mesmo tempo seria a insistência que o §9.6 proíbe (e tornaria ilegível o
            `origin` do evento). Dispensar o cartão tira a insistência; o link garante que a
            porta continua aberta. */}
        {showSignupInvite && inviteDismissed && !signedUpHere ? (
          <View className="flex-row justify-end">
            <Button
              testID="anon-home-signup-link"
              variant="ghost"
              title={t('anonHome.signup.link')}
              onPress={() => acceptInvite('link')}
            />
          </View>
        ) : null}

        <View className="items-center">
          <NinoGuide
            // O Nino não pode prometer o que a tela não mostra: sem arquivo no disco, "guardei o
            // cartoon aqui pra você" é falso na mesma tela que diz que não achou o cartoon (ADR
            // 0007 regra 3 — apelo emocional só vale honesto).
            message={cartoon ? t('anonHome.greeting') : t('anonHome.greetingWithoutCartoon')}
            expression="happy"
            variant="stage"
            testID="anon-home-nino"
          />
        </View>

        {cartoon ? (
          <CartoonShowcase
            cartoon={cartoon}
            executor={shareExecutor}
            storiesRef={shareStoriesRef}
            feedRef={shareFeedRef}
            onOpenShareFormat={openShareFormat}
          />
        ) : (
          // Só chega aqui quem apagou o arquivo entre o portão e esta tela (retirada de
          // consentimento, limpeza de dados). Sem imagem, mas também sem beco: o "Fazer outro"
          // abaixo continua sendo saída — por isso o vazio NÃO carrega CTA próprio, que seria o
          // mesmo botão duas vezes na mesma tela.
          //
          // `compact` e não `full`: o mascote de corpo inteiro já está no balão logo acima, e o
          // `full` o colocaria duas vezes na mesma dobra.
          <EmptyState
            variant="compact"
            testID="anon-home-no-cartoon"
            title={t('anonHome.emptyTitle')}
            body={t('anonHome.empty')}
          />
        )}

        <Button
          testID="anon-home-another"
          title={t('anonHome.another')}
          onPress={() => router.push('/another-cartoon')}
        />

        {/* Criada a conta, o convite some inteiro: cartão e link. Continuar oferecendo "criar
            conta" a quem acabou de criar é o mesmo esquecimento que esta tela existe para apagar,
            só que do outro lado. A tela não consulta `useAuth()` de propósito (é a cerca do "sem
            conta" que o teste desta casa protege) — o próprio sinal consumido já basta. */}
        {!showSignupInvite || inviteDismissed || signedUpHere ? null : (
          <SignupInviteCard onAccept={() => acceptInvite('card')} onDecline={declineInvite} />
        )}
      </ScrollView>
    </Screen>
  );
}

import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { Banner, Button, Confetti, Screen, Sparkles } from '@/components/ui';
import { resolveAnonReturnDestination, useAnonReturn } from '@/hooks/useAnonReturn';
import { useGeneration } from '@/hooks/useGeneration';
import { useGenerationContinuity } from '@/hooks/useGenerationContinuity';
import { useSetRating } from '@/hooks/useSetRating';
import { copyText } from '@/lib/clipboard';
import { DEV_PET_DATA_URL } from '@/lib/dev/test-pet';
import { track, trackWithSession } from '@/lib/analytics';
import { classifyGenerationDegradedState } from '@/lib/generationErrors';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { type ShareChoice, useSheetReturnStore } from '@/stores/useSheetReturnStore';

import { CaptureHeader } from './components/CaptureHeader';
import { CaptureStart } from './components/CaptureStart';
import { GenerationErrorScreen } from './components/GenerationErrorScreen';
import { GenerationSkeleton } from './components/GenerationSkeleton';
import { GuidedCapture } from './components/GuidedCapture';
import { PetNamePrompt } from './components/PetNamePrompt';
import { PhotoConfirm } from './components/PhotoConfirm';
import { RevealScrollArea } from './components/RevealScrollArea';
import { SetReveal } from './components/SetReveal';
import { SignUpInvite } from './components/SignUpInvite';
import { SingleReveal } from './components/SingleReveal';
import { useCapturePhotoSource } from './hooks/useCapturePhotoSource';
import { useGenerationFailureReport } from './hooks/useGenerationFailureReport';
import { usePostSignupSeed } from './hooks/usePostSignupSeed';
import { useVisionIdentitySync } from './hooks/useVisionIdentitySync';

// Publishable key não é segredo (regra 7 do CLAUDE.md é sobre segredos server-side) — só
// controla se o CTA/sheet de signup (#149) aparece: sem Clerk configurado, degrada pro mesmo
// comportamento de antes (funil aha-first 100% anônimo), mesmo padrão de @/auth/AuthProvider.
const CLERK_CONFIGURED = !!process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

// Câmera guiada (expo-camera, #6) ou galeria (picker) alimentam o funil ponta a ponta: foto →
// apps/api /generation → poll → reveal do cartoon → rating (#113). Botão DEV (foto embutida)
// some como opção secundária de teste. mode='set' (#114) estende pro grid de 5 expressões +
// rating nível-set, mesmo mecanismo de captura.
//
// #404/#502 — a decomposição: esta tela nasceu de um arquivo de ROTA de 1326 linhas com seis
// subcomponentes inline e duas árvores de tela cheia. O que ficou aqui é o que só a tela sabe:
// qual dos quatro estados está no ar (entrada · confirmação · espera · reveal), a ordem do funil
// pós-reveal (nome → conta) e a saída. Tudo que é mecanismo saiu para `hooks/`, tudo que é
// desenho saiu para `components/`.
export function CaptureScreen() {
  const { t } = useTranslation();
  const {
    status,
    portraitUrl: polledPortraitUrl,
    portraits,
    photo: generatingPhoto,
    identity,
    error,
    generate,
    jobId: polledJobId,
    reset: resetGeneration,
    retry,
    resume,
  } = useGeneration();
  // #339: salva o cartoon no device assim que ele chega e reata, calado, um job deixado em voo.
  // `reset` vem daqui (não do useGeneration) porque também precisa dispensar o cartoon
  // restaurado do disco — senão "Refazer foto" não teria efeito nenhum nesse caminho.
  const { portraitUrl, jobId, restoring, reset } = useGenerationContinuity({
    status,
    jobId: polledJobId,
    portraitUrl: polledPortraitUrl,
    error,
    resume,
    reset: resetGeneration,
  });
  const {
    submit: submitSetRating,
    submitted: setRatingSubmitted,
    errorKey: setRatingErrorKey,
  } = useSetRating();
  // #369: a captura passou a ter DUAS portas. Pelo funil ela chega sem parâmetro (não existe pet
  // ainda — é o aha-first do ADR 0002). Pelo Perfil ela chega com o `petId` do pet cujo cartoon o
  // tutor quer refazer, e é esse id que amarra a geração ao pet no servidor. `useLocalSearchParams`
  // devolve `string | string[]`; só a forma escalar interessa, e qualquer outra coisa vira
  // ausência — um id malformado tem que degradar para "geração órfã", nunca para crash.
  const { petId: petIdParam } = useLocalSearchParams<{ petId?: string | string[] }>();
  const petId = typeof petIdParam === 'string' && petIdParam.length > 0 ? petIdParam : null;
  const photoSource = useCapturePhotoSource({ petId, generate });

  // #149: signup pós-reveal (ADR 0002 aha-first) — nunca antes da foto/geração.
  const [signedUp, setSignedUp] = useState(false);
  const [singleRevealReady, setSingleRevealReady] = useState(false);
  const [copiedRequestId, setCopiedRequestId] = useState<string | null>(null);
  // #341: o passo do nome "termina" tanto por resposta quanto por recusa. É o mesmo estado de
  // propósito — pular não é um caminho de segunda classe, e nada no funil depois disso pergunta
  // de novo nem cobra a pendência.
  const [petNameStepDone, setPetNameStepDone] = useState(false);
  // Recusar o signup é uma porta de verdade (§9.5, +131% de ativação com a saída visível): ela
  // fecha o convite e devolve o usuário ao reveal com compartilhar/salvar intactos (#340).
  // TODO(#341): hoje `/capture` é o ÚNICO lugar que empurra `/sign-up`, então recusar encerra o
  // pedido de conta nesta sessão. É de propósito (reinsistir na mesma tela é chateação), mas a
  // volta tem dono: a casa anônima da #347, que recebe o usuário sem conta e é onde o convite
  // reaparece sem virar nag. Se a #347 mudar de escopo, este caminho fica sem retorno.
  const [signUpDeclined, setSignUpDeclined] = useState(false);
  const signUpCompleted = useSheetReturnStore((state) => state.signUpCompleted);
  const consumeSignUpCompletion = useSheetReturnStore((state) => state.consumeSignUpCompletion);
  // #508 (retomada): a escolha do sheet `/share-format` tem que ser consumida por QUEM a
  // navegação de fato monta/desmonta — esta tela, que É o componente de rota (`app/capture.tsx`
  // a reexporta direto, sem um nível a mais), não o `SingleReveal` aninhado dentro dela.
  // `useFocusEffect` num componente aninhado nunca recebia o evento de foco que o dismiss do sheet
  // emite (medido no device: o executor nunca era chamado); a rota consome e entrega pronta via
  // prop, e o consumo em si não pode esperar o próximo render pra sumir do store — senão um
  // segundo foco (voltar de novo pra esta rota por outro caminho) reexecutaria a mesma escolha.
  const shareChoice = useSheetReturnStore((state) => state.shareChoice);
  const consumeShareChoice = useSheetReturnStore((state) => state.consumeShareChoiceAction);
  const [pendingShareChoice, setPendingShareChoice] = useState<ShareChoice | null>(null);
  const handleShareChoiceHandled = useCallback(() => setPendingShareChoice(null), []);
  useFocusEffect(
    useCallback(() => {
      if (!shareChoice) return;
      consumeShareChoice();
      setPendingShareChoice(shareChoice);
    }, [shareChoice, consumeShareChoice]),
  );
  const { user: authUser } = useAuth();
  const { petSeedFailed } = usePostSignupSeed(signedUp);
  // #370: guarda do recovery de seed falho logo abaixo. O seed só é tentado com `authUser`
  // truthy, mas a REJEIÇÃO pode chegar já sem sessão (`petSeedFailureReason` trata
  // `unauthenticated` — a sessão caiu no meio do caminho); nesse instante `authUser` já
  // lê `null` de novo, e mandar esse toque pra `/pet-profile` despejaria o anônimo nas 4 tabs
  // vazias que a issue existe pra fechar. A leitura do device só roda quando o botão de
  // recovery está de fato em tela e sem sessão — não em todo render anônimo da captura.
  const anonSeedRecoveryReturn = useAnonReturn(petSeedFailed && !authUser);
  // #345: nome do pet para a fala da espera. Vazio no funil de primeira geração (o nome é
  // coletado depois do reveal, logo abaixo) — a GenerationSkeleton cai na fala sem nome, e é o
  // desenho certo: durante a geração só existe interação interrompível sem perda, nunca teclado
  // (spec-06 §9.3 / §11.1). O nome só passa a existir depois que a imagem já pintou.
  const petName = useOnboardingStore((state) => state.petName);
  const setPetName = useOnboardingStore((state) => state.setPetName);
  const busy = status === 'queued' || status === 'processing';
  const isSet = !!portraits && portraits.length > 0;
  // O reveal "chegou" quando a imagem de fato pintou (single) ou o grid existe (set). É o único
  // ponto do funil a partir do qual o produto pode voltar a perguntar qualquer coisa.
  const revealReady = isSet || (!!portraitUrl && singleRevealReady);
  // #341 (spec-06 §9.1, linhas 8 e 9): nome DEPOIS do reveal, signup DEPOIS do nome. A ordem é
  // o produto, não decoração — o nome é o que transforma "criar conta" em "quer que eu guarde o
  // Bidu aqui com você?". Quem já tem sessão não é perguntado de novo.
  const showPetNamePrompt = revealReady && !authUser && !petNameStepDone;
  const showSignUpCta =
    CLERK_CONFIGURED && !authUser && revealReady && petNameStepDone && !signUpDeclined;
  // Nome exibido na copy ancorada. Sem nome o pedido continua de pé, degradado no fallback: o
  // campo nunca foi gate (§9.5).
  const petDisplayName = petName.trim() || t('common.petFallbackName');
  // Retry também dispara um pipeline pago. O ref fecha a janela entre dois toques antes do
  // primeiro re-render, sem colidir com o confirmingRef da confirmação de foto (#294).
  const retryingRef = useRef(false);

  const handleRetry = useCallback(() => {
    if (retryingRef.current) return;
    retryingRef.current = true;
    try {
      void Promise.resolve(retry()).finally(() => {
        retryingRef.current = false;
      });
    } catch {
      retryingRef.current = false;
    }
  }, [retry]);

  useVisionIdentitySync(polledJobId, identity);

  useEffect(() => {
    if (!signUpCompleted) return;
    consumeSignUpCompletion();
    queueMicrotask(() => setSignedUp(true));
  }, [consumeSignUpCompletion, signUpCompleted]);

  // O nome vai pro store, e é de lá que o SingleReveal já o lê: responder muda a copy do próprio
  // reveal na hora ("Esse é o Bidu em cartoon"), que é a razão de existir da pergunta (§10.2 —
  // toda pergunta do Nino tem que se manifestar no que ele devolve).
  const handlePetNameSubmit = useCallback(
    (name: string) => {
      setPetName(name);
      setPetNameStepDone(true);
      trackWithSession('pet_name_captured');
    },
    [setPetName],
  );

  const handlePetNameSkip = useCallback(() => {
    setPetNameStepDone(true);
    trackWithSession('pet_name_skipped');
  }, []);

  // #371: sair da captura sem concluir. Duas naturezas de saída, e a diferença não é cosmética:
  //
  // - COM pilha (veio do Perfil pela #369, ou da casa anônima pelo #347): `back()` devolve o tutor
  //   exatamente de onde ele veio. É a saída honesta — qualquer navegação "inteligente" aqui o
  //   levaria para um lugar que ele não pediu.
  // - SEM pilha (chegou por `replace` no fim do onboarding): não há para onde voltar, então a saída
  //   tem que ser uma navegação DELIBERADA, e `replace` — empilhar aqui deixaria a captura viva por
  //   baixo, que é o beco de novo, só que escondido.
  //
  // O destino do anônimo é o mesmo `useAnonReturn` que o portão e o #370 já usam, com UMA exceção
  // obrigatória: ele pode responder `/capture` (job em voo e nenhum cartoon salvo), e mandar a
  // saída da captura para a captura seria um laço — o tutor tocaria "sair" e continuaria aqui.
  // Nesse caso o destino é o welcome, que é de fato o único outro lugar que existe para quem ainda
  // não tem cartoon nenhum.
  const leaveCapture = useCallback(() => {
    // `canGoBack()` no TOQUE, não no render: um `true` velho faria `back()` virar no-op, e o botão
    // de sair não faria literalmente nada.
    const hasStack = router.canGoBack();
    trackWithSession('capture_abandoned', { had_stack: hasStack });
    if (hasStack) {
      router.back();
      return;
    }
    if (authUser) {
      // #375: era `/pet-profile`, por herança. A aterrissagem pós-funil é a tab HOJE (decisão do
      // Paulo, 2026-07-22): Hoje é a casa e o loop de retenção, o Perfil é destino de CONSULTA.
      // Aterrissar no Perfil ensina o tutor a voltar para uma tela que não pede que ele volte.
      //
      // Vai pro PORTÃO e não pra `/daily-digest` direto porque "autenticado" não implica "tem
      // pet": o review mediu que o órfão cairia num digest com `petId` vazio, onde NENHUM dos
      // quatro estados renderiza — título, mascote e nada para fazer. Seria a "casa sem morador"
      // que o comentário da exceção do seed, mais abaixo, usa como razão para não trocar AQUELE
      // destino. O portão manda quem tem pet pra Hoje e o órfão pro ramo dele.
      router.replace('/');
      return;
    }
    void (async () => {
      const destination = await resolveAnonReturnDestination();
      if (destination === '/anon-home') {
        // O LAÇO DE UM PULO: a casa anônima empilha `/capture` sozinha quando há job em voo
        // (`AnonHome/index.tsx`, o efeito de retomada). Sair daqui para lá com job em voo devolveria
        // o tutor à captura que ele acabou de abandonar. `skipResume` diz à casa que esta chegada é
        // uma SAÍDA deliberada, não um retorno — a retomada continua valendo em toda outra entrada,
        // e o marcador fica no disco, então nada de geração se perde.
        router.replace({ pathname: '/anon-home', params: { skipResume: '1' } });
        return;
      }
      // O laço direto: o hook responde `/capture` quando há job em voo e NENHUM cartoon salvo.
      router.replace(destination === '/capture' ? '/onboarding' : destination);
    })();
  }, [authUser]);

  // set_viewed (#114): dispara uma vez quando o grid do set aparece pela primeira vez.
  const trackedSetViewedRef = useRef(false);
  useEffect(() => {
    if (isSet && !trackedSetViewedRef.current) {
      trackedSetViewedRef.current = true;
      trackWithSession('set_viewed', { count: portraits?.length ?? 0 });
    }
  }, [isSet, portraits]);

  useGenerationFailureReport(error);

  const submitSamePet = useCallback(
    (samePet: boolean) => {
      if (!jobId) return;
      void submitSetRating(jobId, samePet);
    },
    [jobId, submitSetRating],
  );

  const copyRequestId = useCallback((requestId: string) => {
    void copyText(requestId)
      .then(() => setCopiedRequestId(requestId))
      .catch(() => undefined);
  }, []);

  // #344: toda falha do funil resolve pra UM estado desenhado — inclusive os dois 429 e o 429 de
  // formato desconhecido. Nenhum destes caminhos pede permissão de notificação (ADR 0002 / §10.3).
  const degraded = error ? classifyGenerationDegradedState(error) : null;
  const errorPresentation = degraded?.presentation ?? null;

  // #371: a saída, num só lugar, porque a captura tem DOIS retornos de tela cheia. Deixá-la só no
  // de baixo é o que a fez faltar justamente nos estados degradados — e é neles que desistir é
  // mais provável.
  const captureExitLabel = t('capture.exit');
  const captureTitle = t('capture.title');

  if (error && degraded && errorPresentation !== 'banner') {
    return (
      <GenerationErrorScreen
        error={error}
        degraded={degraded}
        copiedRequestId={copiedRequestId}
        onCopyRequestId={copyRequestId}
        onRetry={handleRetry}
        onReset={(guidedRetryReason) => {
          if (guidedRetryReason !== undefined) photoSource.setGuidedHint(guidedRetryReason);
          reset();
        }}
        onExit={leaveCapture}
        exitLabel={captureExitLabel}
        title={captureTitle}
      />
    );
  }

  const showSingleReveal = !!portraitUrl && !isSet;

  return (
    // `Screen variant="stage"` (`padroes-de-tela.md` §3): o gradiente quente de tela inteira que
    // vivia montado à mão AQUI é justamente a origem que a variante colheu. Ele deixa de ser
    // condicional ao reveal — o corredor inteiro é palco (welcome, captura, espera, reveal), e
    // acender a luz só no fim era o degrau que a colheita existe pra apagar.
    <Screen variant="stage" testID="capture-screen">
      {/* #371: a saída fica FORA da área de rolagem, ancorada no topo — uma saída que rola para
          fora da tela não é saída. Some no reveal, e só ali: lá o cartoon já existe e a tela tem
          os próprios caminhos (compartilhar, salvar, conta), então um "sair" competiria com o
          clímax do funil em vez de destravar alguém. Nos outros estados — inclusive gerando, que
          é seguro abandonar porque o job é retomado calado pela #339 — ela está de pé. O título
          viaja com ela pra fora do scroll (#569, mesma linha) — condição própria (`showTitle`),
          não copiada da saída: no grid (isSet) o título continua de pé mesmo sem a saída. */}
      <CaptureHeader
        showExit={!portraitUrl}
        showTitle={!showSingleReveal}
        onExit={leaveCapture}
        exitLabel={captureExitLabel}
        title={captureTitle}
      />

      <RevealScrollArea scroll={!!portraitUrl}>
        {isSet ? (
          <SetReveal
            jobId={jobId}
            portraits={portraits ?? []}
            submitted={setRatingSubmitted}
            errorKey={setRatingErrorKey}
            onSubmitSamePet={submitSamePet}
          />
        ) : null}

        {showSingleReveal ? (
          <SingleReveal
            jobId={jobId}
            portraitUrl={portraitUrl}
            onRetake={(reason) => {
              photoSource.setGuidedHint(reason ?? null);
              reset();
            }}
            onReadyChange={setSingleRevealReady}
            pendingShareChoice={pendingShareChoice}
            onShareChoiceHandled={handleShareChoiceHandled}
          />
        ) : null}

        {showPetNamePrompt ? (
          <PetNamePrompt
            initialName={petName}
            onSubmit={handlePetNameSubmit}
            onSkip={handlePetNameSkip}
          />
        ) : null}

        {showSignUpCta ? (
          <SignUpInvite
            name={petDisplayName}
            onSignUp={() => {
              trackWithSession('signup_prompted', { has_pet_name: petName.trim().length > 0 });
              router.push('/sign-up');
            }}
            onDecline={() => {
              trackWithSession('signup_declined');
              setSignUpDeclined(true);
            }}
          />
        ) : null}

        {petSeedFailed ? (
          <View className="mt-5 w-full gap-3" testID="pet-seed-error-block">
            <Banner testID="pet-seed-error" tone="error" message={t('capture.petSeedError')} />
            <Button
              testID="pet-seed-create-profile"
              variant="secondary"
              title={t('capture.petSeedCreateProfile')}
              onPress={() => {
                trackWithSession('pet_seed_recovery_selected');
                // #370: só quem TEM sessão vai pro shell de tabs; sem ela, o destino é o do
                // anônimo (ver comentário de `anonSeedRecoveryReturn` acima).
                //
                // #375 NÃO troca este `/pet-profile` por `/daily-digest`, e a exceção é o ponto: a
                // regra nova é sobre ATERRISSAGEM POR HERANÇA, e aqui o destino é a promessa
                // EXPLÍCITA do botão. O seed falhou, então não existe pet — o rótulo diz "criar
                // perfil" e o Perfil é onde ele se cria. Mandar para Hoje entregaria uma casa sem
                // morador e quebraria o que o botão prometeu no toque anterior.
                router.replace(authUser ? '/pet-profile' : anonSeedRecoveryReturn.destination);
              }}
            />
          </View>
        ) : null}
      </RevealScrollArea>

      {!portraitUrl && photoSource.guidedCameraOpen ? (
        <GuidedCapture
          onCaptured={photoSource.handleGuidedCaptured}
          onCancel={photoSource.cancelGuidedCapture}
          onPermissionDenied={photoSource.denyCameraPermission}
        />
      ) : null}

      {/* #339: `restoring` segura este bloco pelo tick em que o marcador de job em voo é lido
          do device. Sem ele, TODA retomada piscaria a tela de "tirar foto" antes de pular pra
          espera — a rede de segurança tem que ser calada também visualmente (spec-06 §9.3). */}
      {!portraitUrl && !photoSource.guidedCameraOpen && !restoring ? (
        photoSource.pendingPhoto ? (
          <PhotoConfirm
            dataUrl={photoSource.pendingPhoto.dataUrl}
            source={photoSource.pendingPhoto.source}
            onConfirm={photoSource.confirmPhoto}
            onRetake={photoSource.retakePhoto}
          />
        ) : busy ? (
          <GenerationSkeleton petName={petName} photoDataUrl={generatingPhoto} />
        ) : (
          <CaptureStart
            guidedHint={photoSource.guidedHint}
            permissionDenied={photoSource.permissionDenied}
            bannerError={errorPresentation === 'banner' ? error : null}
            onRetryGeneration={handleRetry}
            onTakePhoto={() =>
              photoSource.runWithConsent(() => void photoSource.handleTakePhotoPress())
            }
            onPickPhoto={() =>
              photoSource.runWithConsent(() => void photoSource.handlePickPhotoPress())
            }
            // Os dois nomes de evento ficam LITERAIS, não montados por ternário: nome de evento é
            // contrato com o PostHog, e contrato que só existe depois de avaliar uma expressão
            // deixa de aparecer num grep — que é como se descobre quem dispara o quê.
            onDevGenerate={(mode) =>
              photoSource.runWithConsent((granted) => {
                if (mode === 'set') {
                  track('dev_generate_set_pressed');
                  trackWithSession('photo_uploaded', { mode: 'set', source: 'dev' });
                } else {
                  track('dev_generate_pressed');
                  trackWithSession('photo_uploaded', { source: 'dev' });
                }
                void generate(DEV_PET_DATA_URL, 'pixar', mode, granted);
              })
            }
          />
        )
      ) : null}

      {/* spec-01 §3/§7: confete e sparkles são ambiente da TELA, não do herói — "o contêiner é um
          overlay absoluto de tela inteira com `pointerEvents='none'`; nenhum dos dois é filho da
          caixa do cutout". Eles viviam DENTRO do palco do reveal, e era isso que obrigava o palco
          a medir 432pt para um cutout de 240: os 96pt de folga existiam para manter os sparkles
          fora da parte quente do glow. Com o ambiente na tela, a folga deixa de ter dono e o
          palco encolhe para o tamanho do herói (#572). */}
      {showSingleReveal ? (
        <View pointerEvents="none" className="absolute inset-0" testID="reveal-ambient">
          <Sparkles testID="reveal-sparkles" active={singleRevealReady} />
          <Confetti testID="reveal-confetti" active={singleRevealReady} />
        </View>
      ) : null}
    </Screen>
  );
}

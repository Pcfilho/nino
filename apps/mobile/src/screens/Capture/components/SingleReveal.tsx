import * as Haptics from 'expo-haptics';
import { Image, type ImageLoadEventData, type ImageSource } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { RATING_TAGS } from '@nino/shared';

import { Banner, Button, Chip, NinoGuide, Text } from '@/components/ui';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useRating } from '@/hooks/useRating';
import { trackWithSession } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { likenessRetryReason, type GuidedRetryReason } from '@/lib/guidedRetry';
import { requestReviewForGesture } from '@/lib/reviewPromptGesture';
import { GuidedRetry } from '@/screens/Capture/components/GuidedRetry';
import { NinoMascot } from '@/components/ui/NinoMascot';
import { useOnboardingStore } from '@/stores/useOnboardingStore';
import { useReviewPromptGateStore } from '@/stores/useReviewPromptGateStore';
import { type ShareChoice } from '@/stores/useSheetReturnStore';

import { ShareCard } from './ShareCard';
import { useShareCorridorExecutor } from './useShareCorridorExecutor';

interface SingleRevealProps {
  jobId: string | null;
  /** #342: a 2ª tentativa leva a CAUSA junto. Sem isso a dica morre na tela que o tutor abandona,
   * e a tentativa "guiada" fica guiada por um toque só. */
  onRetake: (reason?: GuidedRetryReason) => void;
  portraitUrl: string;
  onReadyChange?: (ready: boolean) => void;
  /** #508 (retomada): a escolha do sheet `/share-format`, já consumida do
   * `useSheetReturnStore` pela ROTA (`capture.tsx`) — não por este componente. `SingleReveal` é um
   * componente aninhado dentro da rota, não uma tela: `useFocusEffect` aqui nunca recebia o evento
   * de foco que o dismiss do sheet emite (medido no device — o executor nunca era chamado), porque
   * só quem a navegação de fato monta/desmonta recebe esse evento. A rota consome e entrega pronto
   * via prop; este componente só reage à MUDANÇA do valor, sem navegação nenhuma envolvida. */
  pendingShareChoice: ShareChoice | null;
  /** Confirma para a rota que a escolha em `pendingShareChoice` já foi entregue ao executor —
   * sem isto o mesmo objeto ficaria pendurado e um remount deste componente (ex.: `onRetake`
   * trocando a chave da árvore) o executaria de novo. */
  onShareChoiceHandled: () => void;
}

// Exportados para a cerca do chão (`revealChaoDoHeroi.test.tsx`): ela precisa reconstruir a
// posição do CENTRO da elipse a partir do que foi renderizado, e ler o número daqui é o que a
// mantém medindo a âncora — o que está sob teste — em vez de reafirmar um literal copiado.
export const REVEAL_SIZE = 240;
// #285 · O DISCO MORREU (spec-01 §2, emenda Aconchego v2 de 2026-07-21) e o código não tinha
// sabido. `DISC_SIZE` sai junto: o que sustenta o cutout agora é sombra de contato + glow.
//
// Glow ambiente a ~1.4× a altura do cutout, como a spec fixa.
//
// #572 · O PALCO DEIXOU DE MEDIR 432pt PARA UM CUTOUT DE 240. Ele era `GLOW_SIZE + 96`, e os dois
// termos existiam para hospedar o AMBIENTE: o glow em fluxo e os 96pt de folga para os sparkles
// caírem fora da parte quente dele. Com confete e sparkles promovidos a overlay de TELA — que é o
// que a spec-01 §3/§7 sempre pediu ("nenhum dos dois é filho da caixa do cutout") —, nada disso
// tem dono aqui dentro, e 192pt de vão morto empurravam a pergunta do nome para fora da dobra.
//
// O que sobra é a regra do §6: SUPORTE não ocupa layout. Glow e sombra de contato são absolutos,
// como a sombra já era, e o palco mede exatamente o herói. É o mesmo mecanismo de sobreposição que
// a `ContactShadow` já usa hoje em device (ela desce 13pt abaixo da caixa) — só que agora com 48pt
// de cada lado.
const GLOW_SIZE = Math.round(REVEAL_SIZE * 1.4);
// Sombra de contato: elipse ~150×26pt sob as patas (spec-01 §2), radial quente até transparente.
const CONTACT_SHADOW_WIDTH = 150;
export const CONTACT_SHADOW_HEIGHT = 26;
const SHIMMER_CYCLE_MS = 900;
const HAPTIC_DELAY_MS = 400; // pico do overshoot (scale 1.08 aos 400ms) — spec-01 §3

type ImageState = 'loading' | 'loaded' | 'error';

const RATING_STICKERS = {
  legal: require('../../../../assets/emoji/nino-emoji-coracao.png') as ImageSource,
  ruim: require('../../../../assets/emoji/nino-emoji-pensativo.png') as ImageSource,
};

function RatingSticker({
  verdict,
  label,
  selected,
  dimmed,
}: {
  verdict: 'legal' | 'ruim';
  label: string;
  selected: boolean;
  dimmed: boolean;
}) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = selected
      ? withSequence(
          withSpring(1.12, { damping: 9, stiffness: 220 }),
          withSpring(1.06, { damping: 12, stiffness: 180 }),
        )
      : withSpring(1, { damping: 12, stiffness: 180 });
  }, [scale, selected]);
  const stickerStyle = useAnimatedStyle(() => ({
    opacity: dimmed ? 0.4 : 1,
    transform: [{ translateY: selected ? -2 : 0 }, { scale: scale.value }],
  }));

  return (
    <Animated.View className="items-center" style={stickerStyle}>
      <Image
        testID={`rating-${verdict}-sticker`}
        source={RATING_STICKERS[verdict]}
        style={{ width: 48, height: 48 }}
        contentFit="contain"
        accessibilityElementsHidden
      />
      <Text className="mt-1 text-xs text-ink-soft">{label}</Text>
    </Animated.View>
  );
}

// #285 · O QUE SUBSTITUIU O DISCO, e a substituição é do canon, não minha.
//
// A spec-01 §2 pedia um disco circular sólido atrás do cutout. O GATE DO PAULO o reprovou, com a
// frase que está citada na própria spec: "por que o Nino tem que estar toda vez dentro de um
// círculo simples?". A emenda Aconchego v2 (2026-07-21) matou o disco e prescreveu sombra de
// contato + glow ambiente. O código nunca soube: continuou desenhando o disco por mais quatro
// dias, em cima da tela que o Paulo mais olha.
//
// As duas razões da emenda, e a segunda foi MEDIDA:
//   1. círculo atrás de personagem lê como avatar genérico, não como cena;
//   2. o disco PIORAVA o recorte. O cutout gerado tem a base chapada — 100pt de corte reto,
//      idêntico em todas as colunas (#280). Contra o papel isso passa; contra um campo de cor
//      sólido, geometria briga com geometria e o corte fica gritante.
//
// É por isso que este PR NÃO implementa a máscara de alpha que a #285 pedia no título: a máscara
// era remendo para o corte reto brigar menos com o disco. Sem disco, a sombra de contato absorve
// a base reta — o conserto da causa dispensa o conserto do sintoma. A spec já dizia isso: "a spec
// antiga afirmava que o disco esconde qualquer irregularidade de borda; a tela provou o
// contrário: ele EMOLDURA a irregularidade."
//
// Sombra e glow são sempre QUENTES (radial dos tokens), nunca `shadowColor` cinza de sistema e
// nunca GlassView — o núcleo emocional é opaco (nota design-liquid-glass-nino-g).
//
// #572: `position:'absolute'` sem `inset` — em Yoga um filho absoluto sem âncora herda o
// alinhamento do pai, então ele nasce CENTRADO na caixa do herói e transborda 48pt de cada lado.
// É de propósito: luz de ambiente que ocupa layout vira caixa, e caixa vira vão morto.
function AmbientGlow({ testID }: { testID?: string }) {
  return (
    <View testID={testID} pointerEvents="none" style={{ position: 'absolute' }}>
      <Svg width={GLOW_SIZE} height={GLOW_SIZE}>
        <Defs>
          <RadialGradient id="reveal-ambient-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={colors['peach-highlight']} stopOpacity={0.5} />
            <Stop offset="100%" stopColor={colors['peach-highlight']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={GLOW_SIZE / 2} cy={GLOW_SIZE / 2} r={GLOW_SIZE / 2} fill="url(#reveal-ambient-glow)" />
      </Svg>
    </View>
  );
}

/**
 * A LINHA DO CHÃO do cutout, medida — não presumida.
 *
 * A sombra tem que ficar sob as PATAS. Onde as patas estão depende de onde a imagem termina
 * DENTRO da caixa de 240pt, e com `contentFit="contain"` isso depende da proporção do arquivo:
 * uma imagem mais larga que alta é centralizada verticalmente e sobra tarja embaixo. Esse resto
 * é o `groundInset` — a distância entre a base da CAIXA e a base da IMAGEM.
 *
 * Por que não uma constante: o contrato do servidor NÃO promete cutout quadrado. O QC
 * (`apps/api/src/modules/generation/generation-qc.ts`) exige dimensão mínima e canal alpha, e só;
 * proporção nunca é checada. Ancorar por número fixo seria assumir uma garantia que ninguém deu —
 * exatamente o defeito que este conserto existe para fechar, só que com outra causa.
 *
 * O que AINDA é premissa, e é premissa medida: a base do pet coincide com a base da imagem. Vale
 * porque o cutout sai com a base chapada (#280 mediu 100pt de corte reto, idêntico em todas as
 * colunas). Se um dia o pipeline passar a devolver o pet com folga transparente embaixo, esta
 * função continua certa sobre a IMAGEM e errada sobre o PET — e aí a medida tem que vir do bbox de
 * alfa, não das dimensões do arquivo.
 */
export function groundInsetForSource(sourceWidth: number, sourceHeight: number): number {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight)) return 0;
  if (sourceWidth <= 0 || sourceHeight <= 0) return 0;
  const scale = Math.min(REVEAL_SIZE / sourceWidth, REVEAL_SIZE / sourceHeight);
  return Math.max(0, (REVEAL_SIZE - sourceHeight * scale) / 2);
}

// A sombra de contato é o que dá CHÃO ao cutout — sem ela o pet flutua, que era o problema real
// que o disco resolvia pela solução errada. Fica sob as patas, não atrás do corpo: por isso é
// elipse achatada e ancorada na base do herói, não um círculo centrado.
//
// A ÂNCORA (régua de `docs/design/components/nino-guide.md` §3.3: base do apoio a ±4pt do apoio):
// o CENTRO da elipse fica na linha do chão, não a borda da caixa dela. É o mesmo desenho que o
// `NinoGuide` já usa — lá o `-mt-5` sobre uma caixa de 16pt põe o centro 12pt acima da base do
// mascote, e as patas medidas estão a ~10.9pt (Δ 1.1pt). Metade da elipse fica atrás do pet e
// metade escapa por baixo: é essa metade que lê como chão, e é ela que absorve a base reta do
// recorte — a justificativa que este PR usa para dispensar a máscara de alpha do título da issue
// só vale porque existe contato.
function ContactShadow({ testID, groundInset }: { testID?: string; groundInset: number }) {
  return (
    <View
      testID={testID}
      pointerEvents="none"
      // Negativo é o caso NORMAL, não a exceção: com cutout quadrado o `groundInset` é 0 e a
      // elipse desce metade da própria altura para baixo da caixa do herói.
      style={{ position: 'absolute', bottom: groundInset - CONTACT_SHADOW_HEIGHT / 2 }}
    >
      <Svg width={CONTACT_SHADOW_WIDTH} height={CONTACT_SHADOW_HEIGHT}>
        <Defs>
          <RadialGradient id="reveal-contact-shadow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={colors['brand-peach']} stopOpacity={0.35} />
            <Stop offset="100%" stopColor={colors['brand-peach']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={CONTACT_SHADOW_WIDTH / 2}
          cy={CONTACT_SHADOW_HEIGHT / 2}
          rx={CONTACT_SHADOW_WIDTH / 2}
          ry={CONTACT_SHADOW_HEIGHT / 2}
          fill="url(#reveal-contact-shadow)"
        />
      </Svg>
    </View>
  );
}

// Shimmer enquanto a imagem carrega (§6) — mesma linguagem do skeleton da geração
// (GenerationSkeleton), repeat FINITO: nunca deixa timer pendente se o teste não simular o
// onLoad (lição do #230/#266 — withRepeat(-1) trava a saída do Jest).
function ImageShimmer({ testID }: { testID?: string }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: SHIMMER_CYCLE_MS, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.5, { duration: SHIMMER_CYCLE_MS, easing: Easing.inOut(Easing.ease) }),
      ),
      40,
      false,
    );
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          width: REVEAL_SIZE,
          height: REVEAL_SIZE,
          borderRadius: REVEAL_SIZE / 2,
          backgroundColor: colors.muted,
        },
      ]}
    />
  );
}

// Bloco herói único — o momento "uau" do fluxo (#4, extraído de capture.tsx). Componente
// próprio (não inline no pai) pra que seu useRating() só monte quando de fato há um
// portraitUrl single; em modo set o pai não paga o custo de um hook não-usado (ver review
// da #132).
export function SingleReveal({
  jobId,
  portraitUrl,
  onRetake,
  onReadyChange,
  pendingShareChoice,
  onShareChoiceHandled,
}: SingleRevealProps) {
  const { t } = useTranslation();
  const { submit, submitted, errorKey: ratingErrorKey } = useRating();
  const [verdict, setVerdict] = useState<'legal' | 'ruim' | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [showNegativeFlow, setShowNegativeFlow] = useState(false);
  // #342: a 2ª tentativa guiada, com a causa já resolvida a partir das tags marcadas. `null` = a
  // oferta ainda não existe; `declinedGuidedRetry` = ele disse "deixa assim" e a oferta some.
  const [guidedRetryReason, setGuidedRetryReason] = useState<GuidedRetryReason | null>(null);
  const [declinedGuidedRetry, setDeclinedGuidedRetry] = useState(false);
  const [imageState, setImageState] = useState<ImageState>('loading');
  const [imageKey, setImageKey] = useState(0);
  // Onde a IMAGEM termina dentro da caixa do herói — só se sabe depois do onLoad, porque depende
  // da proporção do arquivo. Antes disso vale 0, que é o caso do cutout quadrado (o normal) e
  // também o único palpite honesto enquanto não há arquivo nenhum. Ver `groundInsetForSource`.
  const [groundInset, setGroundInset] = useState(0);
  const reduceMotion = useReduceMotion();
  const blockReviewPrompt = useReviewPromptGateStore((s) => s.blockReviewPrompt);
  const releaseReviewPrompt = useReviewPromptGateStore((s) => s.releaseReviewPrompt);
  const petName = useOnboardingStore((s) => s.petName);
  const name = petName.trim() || t('common.petFallbackName');

  // #508: os `ShareCard` (com watermark) vivem AQUI, fora da tela, pelo tempo de vida inteiro do
  // reveal — não dentro do sheet `/share-format`. É o que permite à origem capturar/compartilhar
  // DEPOIS que o sheet já fechou (ver `useShareCorridorExecutor` para o porquê da UIKit exigir
  // isso). `pointerEvents="none"` + posição fora da tela: existem só para o `captureRef`.
  const shareStoriesRef = useRef<View>(null);
  const shareFeedRef = useRef<View>(null);
  const shareExecutor = useShareCorridorExecutor({ stories: shareStoriesRef, feed: shareFeedRef });

  // `runFormat` fecha sobre `jobId`/`shareExecutor` e é redefinida a cada render; a ref evita que
  // o efeito abaixo capture uma versão velha dela sem precisar listar tudo isso como dependência —
  // mesmo mecanismo do `shareRef` em `PetShareScreen` (#508).
  const executeShareChoice = useCallback(
    (choice: ShareChoice) => {
      void shareExecutor.runFormat(choice.format, choice.intent, jobId);
    },
    [shareExecutor, jobId],
  );
  const executeShareChoiceRef = useRef(executeShareChoice);
  useEffect(() => {
    executeShareChoiceRef.current = executeShareChoice;
  });

  // `pendingShareChoice` chega PRONTO da rota (ver o comentário da prop) — este efeito só reage à
  // mudança do valor, sem `useFocusEffect` nem leitura de store: navegação já aconteceu antes de a
  // prop mudar, então não há evento de foco para perder aqui dentro.
  useEffect(() => {
    if (!pendingShareChoice) return;
    executeShareChoiceRef.current(pendingShareChoice);
    onShareChoiceHandled();
  }, [pendingShareChoice, onShareChoiceHandled]);

  useEffect(() => {
    onReadyChange?.(imageState === 'loaded');
  }, [imageState, onReadyChange]);

  // Pop-in spring do herói (spec-01 §3) — scale 0.5→1.08→1.0 + fade. Reduce Motion → só fade
  // 300ms, sem overshoot (§3 "nada compete com o herói" + regra de motion herdada).
  const heroOpacity = useSharedValue(0);
  const heroScale = useSharedValue(0.5);
  const heroStyle = useAnimatedStyle(() => ({
    opacity: heroOpacity.value,
    transform: [{ scale: heroScale.value }],
  }));

  // portrait_revealed/rating_prompted + a coreografia inteira (pop-in/confete/sparkles/haptic)
  // disparam quando a imagem de fato pinta (onLoad), não no mount — a festa espera o
  // aniversariante (§6: "confete NÃO dispara até a imagem pintar"). Ref evita retrigger em
  // re-render com o mesmo portraitUrl (mesmo padrão do capture.tsx).
  const trackedRevealRef = useRef<string | null>(null);
  useEffect(() => {
    if (imageState !== 'loaded') return;
    if (reduceMotion) {
      heroOpacity.value = withTiming(1, { duration: 300 });
      heroScale.value = 1;
    } else {
      heroOpacity.value = withTiming(1, { duration: 250 });
      heroScale.value = withSequence(
        withTiming(1.08, { duration: 400, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 200 }),
      );
    }

    if (trackedRevealRef.current === portraitUrl) return;
    trackedRevealRef.current = portraitUrl;
    trackWithSession('portrait_revealed', { generation_job_id: jobId });
    trackWithSession('rating_prompted', { generation_job_id: jobId });

    // Haptic no pico do overshoot, não no disparo do efeito (Reduce Motion não tem pico pra
    // esperar — dispara junto do fade).
    const timer = setTimeout(() => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }, reduceMotion ? 0 : HAPTIC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [imageState, jobId, portraitUrl, reduceMotion, heroOpacity, heroScale]);

  // #343: o pedido de avaliação NÃO nasce mais de um efeito do reveal. Ele é chamado à mão pelos
  // gestos de satisfação (👍 aqui embaixo; compartilhar/salvar no `ShareFormatScreen`), e toda a
  // decisão de pedir ou não mora em `requestReviewForGesture` (spec-06 §9.4 / §11.4). O que
  // sobrou aqui é o gesto; o que ele significa — inclusive o registro da decisão de compliance
  // que a #342 deixou aqui — mudou de casa junto com a decisão.

  function toggleTag(tag: string) {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t2) => t2 !== tag) : [...prev, tag]));
  }

  // Última tentativa de envio, guardada pra que uma falha de rede tenha como ser REFEITA. Sem
  // isso, o 👎 que falha some junto com o bloco de rating (a 2ª tentativa toma o lugar dele) e o
  // rating morre calado — a issue diz que ele "continua sendo registrado", não "continua sendo
  // disparado". Ver `retryRating()`.
  const lastRatingRef = useRef<{ verdict: 'legal' | 'ruim'; tags: string[] } | null>(null);

  function sendRating(payload: { verdict: 'legal' | 'ruim'; tags: string[] }) {
    if (!jobId) return;
    lastRatingRef.current = payload;
    void submit(jobId, { expression: 'heroi', ...payload });
  }

  function retryRating() {
    const last = lastRatingRef.current;
    if (!last) return;
    sendRating(last);
  }

  // 👍 auto-envia na hora (hierarquia §4: caminho feliz é 1 toque, sem botão "Enviar" extra).
  // 👎 só abre as tags — o envio fica pro botão secundário (fluxo atual, sem hierarquia nova).
  function handleLike() {
    if (!jobId) return;
    setVerdict('legal');
    // Correção de veredito: 👎 por engano e depois 👍 não pode deixar a trava do review presa
    // (o 👎 tranca no toque, antes de qualquer envio). Solta SÓ este cartoon — reprovações de
    // outros jobs seguem valendo. E a ordem importa: soltar ANTES de pedir, senão o próprio
    // bloqueio deste job emudeceria o gesto que acabou de corrigi-lo.
    releaseReviewPrompt(jobId);
    sendRating({ verdict: 'legal', tags: [] });
    // #343: o gesto de satisfação é o TOQUE, não a confirmação do POST — mesma leitura que a #342
    // usa pra trancar no 👎. Quem disse "ficou parecido" disse independente da rede; amarrar o
    // pedido ao `submitted` faria a avaliação depender de um request que falha em silêncio.
    void requestReviewForGesture('rating_positive', jobId);
  }

  function handleDislike() {
    // Mesma guarda do 👍: sem job não há o que avaliar nem o que travar. Sem ela, um 👎 com
    // `jobId` null gravava um bloqueio com chave `null` — inútil (o envio nem acontece) e capaz
    // de travar leituras `null` de outros pontos do funil.
    if (!jobId) return;
    setVerdict('ruim');
    setShowNegativeFlow(true);
    // Tranca ANTES do envio: a acusação já foi feita no toque. Se o POST do rating falhar, o
    // review prompt continua bloqueado do mesmo jeito (a frustração não depende da rede).
    blockReviewPrompt('negative-likeness', jobId);
  }

  // O rating CONTINUA sendo enviado (dataset de qualidade, #113) — a 2ª tentativa é o que o app
  // devolve por cima, não um substituto da pergunta.
  function submitNegativeRating() {
    if (!jobId) return;
    sendRating({ verdict: 'ruim', tags });
    setGuidedRetryReason(likenessRetryReason(tags));
  }

  // O evento do `expo-image` traz as dimensões INTRÍNSECAS do arquivo (`source`), que é a única
  // via de saber a proporção sem pedir nada ao servidor. `source` é opcional no tipo, e um
  // undefined aqui degrada para inset 0 — nunca para NaN em `bottom`, que apagaria a sombra.
  function handleImageLoad(event?: ImageLoadEventData) {
    setGroundInset(groundInsetForSource(event?.source?.width ?? 0, event?.source?.height ?? 0));
    setImageState('loaded');
  }

  function handleImageError() {
    setImageState('error');
  }

  function retryImageLoad() {
    setImageState('loading');
    setImageKey((key) => key + 1);
  }

  // Share (#5/#157): o CTA navega pro sheet nativo de formato (rota `/share-format`, formSheet) —
  // o sheet só devolve o FORMATO escolhido (`useSheetReturnStore.shareChoice`); quem executa
  // captureRef/Sharing/MediaLibrary é ESTE componente, quando a rota (`capture.tsx`) entrega a
  // escolha via `pendingShareChoice` (#508, ver `useShareCorridorExecutor`). #340 — compartilhar E
  // salvar, ambos livres sem conta (spec-06
  // §9.4/§11.5): o print é o canal de aquisição e o signup vende continuidade, nunca a custódia do
  // arquivo. Nenhum dos dois CTAs consulta sessão, entitlement ou paywall. O `intent` só decide o
  // que a execução faz depois da escolha de formato — o objeto capturado é o mesmo ShareCard com
  // watermark nos dois casos.
  function openShareSheet(intent: 'share' | 'save') {
    router.push({
      pathname: '/share-format',
      params: { portraitUrl, jobId: jobId ?? undefined, intent },
    });
  }

  const showGuidedRetry =
    imageState === 'loaded' && guidedRetryReason !== null && !declinedGuidedRetry;

  return (
    <View
      className={cn('mt-2 w-full items-center', imageState === 'error' && 'flex-1')}
      testID="capture-reveal"
    >
      {/* Título/subtítulo só com reveal bem-sucedido (achado Frida, ADR 0007 "mentira
          emocional") — fanfarra anuncia o cartoon; a falha não é dele, é do carregamento. */}
      {imageState === 'loaded' ? (
        <>
          <Text role="title" testID="reveal-title">
            {t('reveal.title')}
          </Text>
          <Text className="mt-1 text-sm text-ink-soft" testID="reveal-subtitle">
            {t('reveal.subtitle', { name })}
          </Text>
        </>
      ) : null}

      {imageState === 'error' ? null : (
        // #572: o palco mede o HERÓI. Ele continua existindo como caixa própria (e não colapsa no
        // `reveal-hero-ground`) porque é ele que ancora o AMBIENTE — hoje o glow, amanhã o que
        // ocupar o lugar dele — enquanto o `ground` ancora o CHÃO. Duas âncoras, dois donos:
        // fundi-las devolveria o acoplamento que a #285 desfez.
        <View
          testID="reveal-stage"
          className="mt-5 items-center justify-center"
          style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
        >
          <AmbientGlow testID="reveal-ambient-glow" />

          {/* #285 · O CHÃO É ESTRUTURAL, e é por isso que este `View` existe.
              A sombra já esteve `bottom: 0` direto no palco, com o herói de {REVEAL_SIZE}pt
              centrado dentro de uma caixa maior: ela ficava ancorada na base da CAIXA, 22pt
              abaixo da base do PET, com o núcleo da elipse 35pt abaixo das patas. Sombra sem
              contato não dá chão a ninguém — e derrubava junto a razão pela qual o #285
              dispensa a máscara de alpha ("sem disco, a sombra absorve a base reta": sem
              contato, nada é absorvido).
              Consertar por aritmética (`bottom: (GLOW_SIZE - REVEAL_SIZE) / 2`) devolveria o
              número certo e MANTERIA o defeito de fábrica: qualquer mexida no palco ou no glow
              desancoraria a sombra de novo, em silêncio. Com o wrapper, sombra e herói dividem
              a mesma caixa por construção, e nenhuma medida do palco entra na conta. */}
          <View
            testID="reveal-hero-ground"
            className="items-center justify-center"
            style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
          >
            <ContactShadow testID="reveal-contact-shadow" groundInset={groundInset} />

            <Animated.View
              testID="reveal-hero"
              style={[heroStyle, { width: REVEAL_SIZE, height: REVEAL_SIZE }]}
            >
              <Image
                key={imageKey}
                testID="reveal-image"
                source={{ uri: portraitUrl }}
                style={{ width: REVEAL_SIZE, height: REVEAL_SIZE }}
                contentFit="contain"
                onLoad={handleImageLoad}
                onError={handleImageError}
              />

              {imageState === 'loaded' ? (
                <View
                  pointerEvents="none"
                  className="absolute -bottom-1 -left-3"
                  testID="reveal-nino-peek"
                >
                  <NinoMascot size={72} pose="celebrating" />
                </View>
              ) : null}
            </Animated.View>
          </View>

          {imageState === 'loading' ? (
            <View style={{ position: 'absolute' }}>
              <ImageShimmer testID="reveal-shimmer" />
            </View>
          ) : null}
        </View>
      )}

      {/* #385: o painel de ações SAI DE CIMA DO CARTOON. Ele nasceu flutuando sobre o retrato
          (glass + scrim `bg-night/70`, caso canônico de controle-sobre-mídia da spec-01 §2/§4), e o
          gate do Paulo de 2026-07-22 reprovou justamente isso: o cutout é o ativo emocional e o
          momento de aha, e cobrir a arte no instante em que ela aparece pela primeira vez custa
          mais do que a economia de espaço vertical. A spec-01 foi emendada junto com este commit —
          sem isso a próxima leitura dela devolve o botão pra cima da arte.

          Com a barra sobre o PAPEL, os dois tratamentos anteriores perdem a premissa:
          - glass (`FloatingSurface`) só se justifica sobre mídia; sobre papel vira contêiner duplo;
          - o scrim `bg-night/70` existia para sobreviver a um retrato de cor arbitrária (#284).
            Duas pílulas escuras sobre o creme roubariam a hierarquia da ÚNICA pílula laranja da
            tela (spec-01 §4). Viram `secondary` — o mesmo tratamento dos outros botões de apoio
            deste arquivo. A metade-componente da cerca do #284 migrou para o `PetShareCard`, que
            continua desenhando scrim sobre retrato; a metade-aritmética (`lib/contrast.test.ts`)
            fica onde está, intacta. */}
      {/* #508: os dois `ShareCard` (stories/feed, com watermark) ficam pré-renderizados fora da
          tela pelo tempo de vida inteiro do reveal — não só enquanto o sheet de formato está
          aberto. É o que garante que `captureRef` encontra o mesmo card renderizado quando a
          escolha volta do sheet, já fechado (ver `useShareCorridorExecutor`). */}
      <View pointerEvents="none" style={{ position: 'absolute', left: -9999, top: -9999 }}>
        <ShareCard ref={shareStoriesRef} portraitUrl={portraitUrl} format="stories" />
        <ShareCard ref={shareFeedRef} portraitUrl={portraitUrl} format="feed" />
      </View>

      {imageState === 'loaded' ? (
        <View
          testID="reveal-actions-panel"
          className="mt-5 w-full flex-row items-center justify-center gap-3"
        >
          {/* #470: o hairline do `secondary` é `ink-mute` e não `border-border` — o padrão mede
              1.23:1 sobre o papel, abaixo do piso 3:1 do WCAG 1.4.11 pra limite de componente (o
              CTA de compartilhar do reveal é justamente o call-site que carrega a meta de share
              >25%). Vive no `Button` desde a colheita; cerca em button-classes.test.ts. */}
          <Button
            testID="reveal-share"
            variant="secondary"
            icon="square.and.arrow.up"
            disabled={shareExecutor.busy}
            onPress={() => openShareSheet('share')}
            title={t('reveal.share')}
          />
          <Button
            testID="reveal-save"
            variant="secondary"
            icon="arrow.down.to.line"
            disabled={shareExecutor.busy}
            onPress={() => openShareSheet('save')}
            title={t('reveal.save')}
          />
        </View>
      ) : null}

      {/* #508 — a execução do compartilhar/salvar mudou de casa (do sheet, já fechado, pra cá), e
          o feedback de resultado (sucesso ao salvar, erro, a saída de "compartilhar agora" quando
          a galeria é recusada) muda de casa junto: o sheet não existe mais quando o resultado
          chega. */}
      {imageState === 'loaded' && shareExecutor.saved ? (
        <Text testID="reveal-save-success" className="mt-2 text-center text-foreground">
          {t('reveal.saveSuccess')}
        </Text>
      ) : null}

      {imageState === 'loaded' && shareExecutor.error ? (
        <View className="mt-3 w-full items-center gap-3" testID="reveal-share-error-block">
          <Text testID="reveal-share-error" className="text-center text-destructive">
            {shareExecutor.error}
          </Text>
          {shareExecutor.deniedFormat ? (
            <Button
              testID="reveal-share-instead"
              disabled={shareExecutor.busy}
              onPress={() => void shareExecutor.runFormat(shareExecutor.deniedFormat!, 'share', jobId)}
              title={t('reveal.shareInstead')}
            />
          ) : null}
        </View>
      ) : null}

      {imageState === 'error' ? (
        // #285 (A3) · "o erro flutua no terço inferior com metade da tela em branco". A METADE
        // ÚTIL daquela crítica é o desequilíbrio, e ela se resolve com `justify-center`: o bloco
        // (Nino + fala + recuperação) passa a ocupar o meio em vez de encostar num extremo.
        //
        // A PRESCRIÇÃO da issue — "reusar o EmptyState compact" — NÃO foi seguida, e a razão é
        // posterior a ela: quando a #285 foi escrita, este estado era copy solta num vazio. Hoje
        // ele é NinoGuide (mascote + fala), e o #388 fixou que a linguagem dos erros do reveal é
        // essa. Trocar por EmptyState agora criaria DUAS linguagens para o mesmo momento, que é
        // literalmente o risco que a #388 mandou coordenar. Prescrição de issue envelhece; o
        // problema que ela descreve, não.
        <View
          className="mt-2 w-full flex-1 items-center justify-center px-4 pb-6 pt-3"
          testID="reveal-image-error"
        >
          <NinoGuide variant="stage" expression="desculpas" message={t('reveal.loadError')} />
          {/* #384: a caixa de recuperação tinha `height: 280` escrito DUAS vezes (na superfície e
              no View interno), então o conteúdo não definia a altura em momento nenhum — dois
              botões dentro de uma caixa de 280pt, separados por `gap-10`. O gate do Paulo leu o
              vazio resultante como "padding enorme, cara de slop", e leu certo.

              Três coisas saem, não só o número:
              1. as duas alturas fixas — a altura vem do conteúdo;
              2. o `FloatingSurface` — ele é contêiner duplo aqui. O corpo visual deste estado já é
                 o `NinoGuide` acima; um card em volta de dois botões é o mesmo defeito que a
                 spec-12 §2 matou no hub de Saúde. (A spec-01 §5, emendada no #385, já registra que
                 este era o último glass da tela.)
              3. o `gap-10` de 40pt — pílula primária e link de texto NÃO são pares. A distância
                 entre eles passa a ser a mesma do estado feliz (`reveal-plan-cta` → `reveal-retake`),
                 que é onde esse par já tem uma resposta neste arquivo. */}
          <View testID="reveal-recovery-surface" className="mt-5 w-full items-center gap-3">
            <Button
              testID="reveal-retry"
              variant="primary-gradient"
              size="lg"
              onPress={retryImageLoad}
              title={t('reveal.retry')}
            />
            <Pressable
              testID="reveal-retake"
              onPress={() => onRetake()}
              className="self-center px-5 py-3"
            >
              {/* spec-01 §4: "Refazer foto | texto-botão ink-soft, sem contorno". No estado de
                  erro ele estava em `text-primary`, competindo com a pílula laranja logo acima —
                  a mesma inversão de hierarquia que o gap-10 fazia. Agora os dois estados falam
                  a mesma língua. */}
              <Text className="text-sm font-semibold text-ink-soft">{t('reveal.retakePhoto')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {imageState === 'loaded' && submitted ? (
        <Text className="mt-5 font-semibold text-foreground" testID="rating-enviado">
          {t('rating.enviado')}
        </Text>
      ) : null}

      {/* #342: likeness reprovado abre a 2ª tentativa guiada aqui mesmo, sem tirar o cartoon da
          tela (compartilhar/salvar seguem livres, §9.4). */}
      {showGuidedRetry && guidedRetryReason ? (
        <GuidedRetry
          reason={guidedRetryReason}
          jobId={jobId}
          onAccept={() => onRetake(guidedRetryReason)}
          onDecline={() => setDeclinedGuidedRetry(true)}
        />
      ) : null}

      {/* "Deixa assim" é caminho de primeira classe: o app agradece, para de cobrar e devolve o
          reveal inteiro (plano, compartilhar, refazer). Nenhuma acusação fica pendurada. */}
      {imageState === 'loaded' && declinedGuidedRetry ? (
        <Text className="mt-4 text-center text-sm text-ink-soft" testID="guided-retry-declined">
          {t('reveal.guidedRetry.declined')}
        </Text>
      ) : null}

      {/* #342: assim que a 2ª tentativa abre, o bloco de PERGUNTA sai. Manter "o que ficou errado?"
          embaixo de "me deixa tentar outra vez?" é duas perguntas concorrentes na mesma tela. O
          aviso de falha do envio NÃO sai junto — ele mora fora deste bloco, logo abaixo. */}
      {imageState === 'loaded' && !submitted && !guidedRetryReason ? (
        <View className="mt-5 w-full items-center gap-3" testID="rating-block">
          <Text role="body">{t('rating.parece')}</Text>

          {/* O alvo de toque cresce por `hitSlop`, não por padding: o sticker de 48pt + rótulo já
              é o desenho aprovado (direção §4), e engordar a caixa dele custaria altura numa tela
              que a #572 acabou de apertar. Mesma solução do `Chip`. */}
          <View className="flex-row gap-8">
            <Pressable
              testID="rating-legal"
              onPress={handleLike}
              accessibilityLabel={t('rating.sticker.legal')}
              hitSlop={8}
              className="items-center"
            >
              <RatingSticker
                verdict="legal"
                label={t('rating.sticker.legal')}
                selected={verdict === 'legal'}
                dimmed={verdict !== null && verdict !== 'legal'}
              />
            </Pressable>
            <Pressable
              testID="rating-ruim"
              onPress={handleDislike}
              accessibilityLabel={t('rating.sticker.ruim')}
              hitSlop={8}
              className="items-center"
            >
              <RatingSticker
                verdict="ruim"
                label={t('rating.sticker.ruim')}
                selected={verdict === 'ruim'}
                dimmed={verdict !== null && verdict !== 'ruim'}
              />
            </Pressable>
          </View>

          {showNegativeFlow ? (
            <>
              {/* `Chip` e não pílula à mão: marcar o que ficou errado é SELEÇÃO, e o selecionado
                  nunca pode ser `bg-primary` (critério 7 de `hierarquia-de-botoes.md`) — o
                  `accent` que já estava aqui é exatamente o que o componente colheu. */}
              <View className="flex-row flex-wrap justify-center gap-2" testID="rating-tags">
                {RATING_TAGS.map((tag) => (
                  <Chip
                    key={tag}
                    testID={`rating-tag-${tag}`}
                    label={t(`rating.tag.${tag}`)}
                    selected={tags.includes(tag)}
                    onPress={() => toggleTag(tag)}
                  />
                ))}
              </View>

              <Button
                testID="rating-submit"
                variant="secondary"
                onPress={submitNegativeRating}
                title={t('rating.enviar')}
              />
            </>
          ) : null}
        </View>
      ) : null}

      {/* #342 (revisão do PR #424): o aviso de falha do rating vive FORA do bloco de rating. Ele
          ficava dentro, e a 2ª tentativa guiada — que abre no mesmo toque que dispara o POST, antes
          da resposta — levava o aviso embora junto com os botões. O resultado era assimétrico: 👍
          que falha continuava recuperável, 👎 que falha sumia sem deixar rastro. A issue manda o
          rating "continuar sendo registrado"; disparar não é registrar. Aqui ele sobrevive à oferta
          e traz o próprio botão de reenvio, sem tirar o tutor da 2ª tentativa. */}
      {imageState === 'loaded' && ratingErrorKey ? (
        // `Banner` com ação em texto (`padroes-de-tela.md` §7/§8.3: erro é Banner, nunca `<Text>`
        // solto). O reenvio deixa de ser pílula de propósito — uma segunda pílula aqui competiria
        // com o único CTA laranja da tela, que é o que a `action` do Banner existe para evitar.
        <View className="mt-3 w-full" testID="rating-error-block">
          <Banner
            testID="rating-error"
            tone="error"
            message={t(ratingErrorKey)}
            action={{ label: t('rating.error.retry'), onPress: retryRating }}
          />
        </View>
      ) : null}

      {/* CTA pro plano personalizado (#41, M20) — pico emocional pós-reveal. Só aparece com reveal
          bem-sucedido (achado Frida: pedir avaliação/plano de uma imagem invisível não faz
          sentido) — a única pílula laranja da tela (hierarquia §4), full-width em gradiente.

          #375: dizia "antes do soft paywall (/paywall)", e deixou de ser verdade no mesmo commit
          que matou aquela aresta. O `/plan` agora fecha no portão. E note quem toca AQUI: o
          autenticado já foi levado pra entrevista pelo `replace` do pós-seed, então quem enxerga
          este botão é quase sempre o ANÔNIMO que recusou o signup — foi por isso que o destino do
          fecho teve de passar a ser o portão, e não o shell. */}
      {imageState === 'loaded' && !showGuidedRetry ? (
        // #386: a copy passou de 19 para 34 caracteres + o nome do pet, e com nome longo (ou com o
        // fallback anônimo "seu pet", que é o caminho PADRÃO do funil novo) a frase quebra em duas
        // linhas. O `Button` centraliza o rótulo por construção (`items-center justify-center`),
        // que é o que a versão à mão precisava declarar com `text-center`: duas linhas centradas é
        // aceitável no pico emocional; rasgado à esquerda não é.
        <View className="mt-5 w-full">
          <Button
            testID="reveal-plan-cta"
            variant="primary-gradient"
            size="lg"
            onPress={() => router.push('/plan')}
            title={t('reveal.planCta', { name })}
          />
        </View>
      ) : null}

      {/* Com a 2ª tentativa guiada na tela, o "refazer foto" pelado sairia: ele é exatamente o
          botão sem orientação que a #342 recusa, e ficaria ao lado do que tem a dica. */}
      {imageState === 'error' || showGuidedRetry ? null : (
        <Pressable testID="reveal-retake" onPress={() => onRetake()} className="mt-3">
          <Text className="text-sm font-semibold text-ink-soft">{t('reveal.retakePhoto')}</Text>
        </Pressable>
      )}
    </View>
  );
}

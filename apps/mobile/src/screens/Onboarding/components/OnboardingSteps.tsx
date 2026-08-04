import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';

import { Button, NinoGuide, NINO_GUIDE_STAGE_MASCOT_SIZE, Text } from '@/components/ui';
import { BLOB_PATHS } from '@/constants/blobPaths';
import { colors } from '@/constants/tokens';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { trackWithSession } from '@/lib/analytics';

interface StepProps {
  onNext: () => void;
}

export const SAGE_BOX = 240;
export const MINT_BOX = 224;
// Fração do viewBox 0-100 até o ponto mais extremo do contorno visível (blob-c à esquerda,
// blob-d à direita) — medidas no contorno real (Sherlock, #266), não estimadas pelos pontos de
// controle: blob-c mín-x = 0.0641, blob-d máx-x = 0.9050.
export const SAGE_VISIBLE_LEFT_PCT = 0.0641;
export const MINT_VISIBLE_RIGHT_PCT = 0.905;
// Folga além da conta mínima — garante corte visível, não só tangente à borda.
export const EDGE_BLEED_MARGIN = 24;

/**
 * Deriva horizontal máxima de um blob, em pt. **É um teto, não um enfeite:** o critério da
 * spec-06 §8 ("cada blob é cortado por pelo menos uma borda da TELA") é uma afirmação sobre a
 * posição do contorno, e mover o blob a torna uma afirmação sobre a posição do contorno *em todo
 * instante do ciclo*. Enquanto este número for menor que `EDGE_BLEED_MARGIN`, o corte sobrevive à
 * animação inteira; se alguém dobrar a amplitude "pra ficar mais vivo", o ambiente desencosta da
 * borda na metade do ciclo e vira objeto parado no canto. Cerca em OnboardingSteps.test.tsx.
 */
export const BLOB_DRIFT_MAX_X = 6;
const SAGE_DRIFT = { x: 5, y: -4, legMs: 5600 };
const MINT_DRIFT = { x: -BLOB_DRIFT_MAX_X, y: 5, legMs: 6800 };

// Blobs ambiente atrás do mascote (spec-06 §2) — formas orgânicas assimétricas em <Path> SVG
// (blob-c/d, §6c do direction-aconchego-v2.md), não círculos: dois círculos com alpha não são
// blobs (emenda Aconchego v2). sage/mint com alpha via style (não são cores novas), sólidos
// (núcleo emocional nunca vira GlassView, nota design-liquid-glass-nino-g).
//
// Offset calculado da LARGURA REAL DA TELA (useWindowDimensions), não um pixel fixo — critério
// novo da spec-06 §8 (emenda 2026-07-21): "cada blob é cortado por pelo menos uma borda da
// TELA", não só "maior que antes". Um pixel fixo só bate nisso no device em que foi medido; a
// conta abaixo garante o corte em qualquer largura de tela. Âncora pela borda VISÍVEL do blob
// (bbox do path), não pela caixa do <Svg> (achado da Frida no #266): um <Path> ocupa ~62-66% da
// área do seu quadro contra 78.5% do círculo antigo, então a caixa cresceu (240/224, eram
// 208/176) pra compensar.
//
// `mascotBox` = a caixa quadrada do mascote, e a AmbientBlobs a DECLARA (width/height + left
// 50% − metade) em vez de herdá-la de um `inset-0`. Herdar deixou de funcionar quando o mascote
// entrou no `NinoGuide` (#604): lá o wrapper tem mais dois filhos (sombra de contato e balão) e
// largura cheia, então "o wrapper encolhe pro tamanho do mascote" virou falso — o `inset-0`
// mediria o bloco inteiro e levaria as âncoras junto, sem quebrar teste nenhum. É o mesmo defeito
// do #266 pela outra porta: lá eram dois literais `176`, aqui seria uma premissa de layout.
// `left: '50%'` + `marginLeft` negativo e não `items-center` no pai: centralizar filho ABSOLUTO
// depende do alinhamento do pai chegar até ele, e essa é justamente a premissa que acabou de
// falhar uma vez nesta tela.
//
// A DERIVA (2026-07-27) mora num wrapper `Animated.View` e não no `<Svg>` porque as âncoras de
// corte são as props `left`/`right` do `<Svg>` — a cerca do §8 lê exatamente esses números. Deriva
// aplicada ali dentro faria a âncora e o movimento disputarem o mesmo campo; num wrapper, o
// deslocamento é RELATIVO à âncora e as duas coisas continuam legíveis separadas. Períodos
// diferentes (5.6s × 6.8s) de propósito: com o mesmo período os dois blobs pulsam juntos e o
// ambiente vira um respiro só, que o olho pega como loop.
function AmbientBlobs({ mascotBox }: { mascotBox: number }) {
  const { width: screenWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const sageDrift = useSharedValue(0);
  const mintDrift = useSharedValue(0);
  // Distância do centro da tela (onde o mascote fica, centralizado) até a borda física.
  const halfGap = (screenWidth - mascotBox) / 2;
  const sageLeft = -(halfGap + SAGE_VISIBLE_LEFT_PCT * SAGE_BOX + EDGE_BLEED_MARGIN);
  const mintRight = -(halfGap + (1 - MINT_VISIBLE_RIGHT_PCT) * MINT_BOX + EDGE_BLEED_MARGIN);

  useEffect(() => {
    if (reduceMotion) {
      sageDrift.value = 0;
      mintDrift.value = 0;
      return;
    }
    const cycle = (legMs: number) =>
      withRepeat(
        withSequence(
          withTiming(1, { duration: legMs, easing: Easing.inOut(Easing.sin) }),
          withTiming(-1, { duration: legMs, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    sageDrift.value = cycle(SAGE_DRIFT.legMs);
    mintDrift.value = cycle(MINT_DRIFT.legMs);
  }, [mintDrift, reduceMotion, sageDrift]);

  const sageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: SAGE_DRIFT.x * sageDrift.value },
      { translateY: SAGE_DRIFT.y * sageDrift.value },
    ],
  }));
  const mintStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: MINT_DRIFT.x * mintDrift.value },
      { translateY: MINT_DRIFT.y * mintDrift.value },
    ],
  }));

  return (
    <View
      pointerEvents="none"
      className="absolute items-center justify-center"
      style={{
        top: 0,
        left: '50%',
        marginLeft: -mascotBox / 2,
        width: mascotBox,
        height: mascotBox,
      }}
    >
      <Animated.View
        testID="onboarding-blob-c-drift"
        pointerEvents="none"
        style={[{ position: 'absolute', inset: 0 }, sageStyle]}
      >
        <Svg
          testID="onboarding-blob-c"
          width={SAGE_BOX}
          height={SAGE_BOX}
          viewBox="0 0 100 100"
          style={{ position: 'absolute', opacity: 0.28, top: -25, left: sageLeft }}
        >
          <Path d={BLOB_PATHS.c} fill={colors.sage} />
        </Svg>
      </Animated.View>
      <Animated.View
        testID="onboarding-blob-d-drift"
        pointerEvents="none"
        style={[{ position: 'absolute', inset: 0 }, mintStyle]}
      >
        <Svg
          testID="onboarding-blob-d"
          width={MINT_BOX}
          height={MINT_BOX}
          viewBox="0 0 100 100"
          style={{ position: 'absolute', opacity: 0.22, bottom: -17, right: mintRight }}
        >
          <Path d={BLOB_PATHS.d} fill={colors.mint} />
        </Svg>
      </Animated.View>
    </View>
  );
}

// --- O CTA -------------------------------------------------------------------------------------
// Tempos. O CTA entra DEPOIS de a fala terminar de chegar (o `NinoGuide` monta o mascote em
// 0-250ms e o balão em 80-330ms): pergunta primeiro, resposta depois. Não é enfeite — é a única
// ordem em que o olho chega ao botão tendo lido o convite.
export const CTA_ENTER_DELAY_MS = 380;
export const CTA_ENTER_MS = 320;
const CTA_RISE = 14;

// A respiração do brilho é a ÚNICA animação contínua abaixo do mascote, e é por isso que ela
// funciona: numa tela onde tudo o mais é lento e ambiente, o olho vai para o que pulsa. Ciclo
// longo (3.2s por perna) para ficar do lado do "vivo" e longe do lado do "piscando".
const GLOW_MIN = 0.55;
const GLOW_MAX = 1;
/** Valor fixo com Reduce Motion: a luz continua na tela, só para de respirar. */
const GLOW_REST = 0.75;
const GLOW_LEG_MS = 3200;
const CTA_HEIGHT = 48; // `h-12` do Button
const GLOW_HEIGHT = 124;

// A poça de luz pousa ACIMA do botão, não em volta dele — a metade de baixo da elipse fica
// escondida atrás da pílula opaca. Duas razões, e a segunda é medida: (a) composicionalmente, a
// luz vem do chão e o botão está plantado nela, em vez de o botão ter um halo, que é adesivo;
// (b) `ink-soft` a 12px tem só ~5.6:1 sobre papel, e qualquer aquecimento extra embaixo do botão
// cairia justamente sobre a microcopy de confiança. Empurrar a luz pra cima resolve o contraste
// por GEOMETRIA em vez de por alfa apertado.
function CtaGlow({ progress }: { progress: SharedValue<number> }) {
  const { width } = useWindowDimensions();
  const style = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <Animated.View
      testID="onboarding-cta-glow"
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: CTA_HEIGHT - GLOW_HEIGHT,
          left: '50%',
          marginLeft: -width / 2,
          width,
          height: GLOW_HEIGHT,
        },
        style,
      ]}
    >
      <Svg width={width} height={GLOW_HEIGHT}>
        <Defs>
          <RadialGradient id="onboarding-cta-glow-fill" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0%" stopColor={colors['peach-highlight']} stopOpacity={0.5} />
            <Stop offset="55%" stopColor={colors['peach-highlight']} stopOpacity={0.22} />
            <Stop offset="100%" stopColor={colors['peach-highlight']} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx={width / 2}
          cy={GLOW_HEIGHT / 2}
          rx={width * 0.42}
          ry={GLOW_HEIGHT / 2}
          fill="url(#onboarding-cta-glow-fill)"
        />
      </Svg>
    </Animated.View>
  );
}

// O vazio vira PESO, não buraco: `1` acima do Nino e `1.35` entre a fala e o CTA. A proporção não
// é estética solta — é o que põe o horizonte do `WelcomeStage` (~62% da tela) DENTRO do vão, de
// modo que o espaço entre a pergunta e a resposta seja chão visível. Era isso ou empilhar mais um
// widget, e a spec-06 §13 proíbe widget substituto aqui.
const TOP_SPACER_FLEX = 1;
const MIDDLE_SPACER_FLEX = 1.35;

// Welcome (spec-06 §2) — a tela mais curta do funil, e a única coisa que ela precisa fazer é
// entregar o CTA. Os cards de arquétipo foram CORTADOS no #300 (o arquétipo escolhido não se
// manifestava no cartoon devolvido: efeito ilegível + promessa quebrada), e o critério da
// spec-06 §13 é explícito — "sem cards de arquétipo E SEM WIDGET SUBSTITUTO no lugar deles".
// O espaço que eles ocupavam é RESPIRO de propósito; não preencher.
//
// A fala do Nino vai no BALÃO (`NinoGuide` `stage`, mascote 160pt) — decisão do Paulo de
// 2026-07-27, de olho no simulador: a tela PEDE uma foto e a copy já é primeira pessoa dele
// ("Oi, eu sou o Nino… Me mostra uma foto do seu pet"), então pela lei do anfitrião ela tem
// fala, e fala mora no balão. É a exceção do welcome saindo do canon: `nino-guide.md` §1/§5/§6
// e `spec-06` §2 mandavam aqui um hero MUDO de 176-234pt, e as duas foram emendadas com esta
// decisão. Repor o `NinoMascot` nu aqui é reabrir o "mascote-selo" que a cerca
// `scripts/check-nino-mascot-imports.js` existe para pegar.
//
// O `floatY` do welcome não sumiu: quem flutua agora é o `stage` (±4pt, mesmo ciclo de 4.8s).
// A amplitude cai de 8 para 4 porque ela é PROPORCIONAL ao mascote (nino-guide.md §2.3, emenda
// 2026-07-22: ~2.5-4.5% da altura — 160pt → 4pt, 180-190pt → 8pt). Reduce Motion continua
// desligando tudo, pelo componente.
export function NinoIntroStep({ onNext }: StepProps) {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const [leaving, setLeaving] = useState(false);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctaOpacity = useSharedValue(0);
  const ctaY = useSharedValue(reduceMotion ? 0 : CTA_RISE);
  const glow = useSharedValue(0);

  useEffect(
    () => () => {
      if (exitTimer.current) {
        clearTimeout(exitTimer.current);
      }
    },
    []
  );

  useEffect(() => {
    ctaOpacity.value = withDelay(CTA_ENTER_DELAY_MS, withTiming(1, { duration: CTA_ENTER_MS }));
    if (reduceMotion) {
      ctaY.value = 0;
      glow.value = GLOW_REST;
      return;
    }
    ctaY.value = withDelay(
      CTA_ENTER_DELAY_MS,
      withTiming(0, { duration: CTA_ENTER_MS, easing: Easing.out(Easing.cubic) })
    );
    glow.value = withDelay(
      CTA_ENTER_DELAY_MS + CTA_ENTER_MS,
      withRepeat(
        withSequence(
          withTiming(GLOW_MAX, { duration: GLOW_LEG_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(GLOW_MIN, { duration: GLOW_LEG_MS, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
  }, [ctaOpacity, ctaY, glow, reduceMotion]);

  const ctaStyle = useAnimatedStyle(() => ({
    opacity: ctaOpacity.value,
    transform: [{ translateY: ctaY.value }],
  }));

  function continueToProof() {
    setLeaving(true);
    trackWithSession('onboarding_nino_morph_completed');
    exitTimer.current = setTimeout(onNext, 220);
  }

  // A composição deixou de ser um bloco centrado e virou CÉU / CHÃO (o `WelcomeStage`, montado
  // full-bleed pela rota). O Nino fala no céu; o CTA é a única coisa plantada no chão, dentro do
  // alcance do polegar. Foi o vazio de ~186pt embaixo do bloco centrado que o Paulo viu no
  // device, e a resposta aqui não é encostar as peças umas nas outras — é dar ao vazio um lugar
  // no mundo, que é literalmente a referência de acabamento que a spec-06 §2 pede (Gentler
  // Streak / Tolan: "o personagem está num LUGAR, não sobre um fundo").
  //
  // Consequência conhecida e para o gate: a distância fala↔CTA cresce. O que segura a leitura de
  // "resposta" não é mais a proximidade de 32pt, é o plano — o CTA é o único objeto do chão, o
  // único com gradiente saturado e o único que respira.
  return (
    <View className="flex-1 items-center">
      <View style={{ flex: TOP_SPACER_FLEX }} />
      <View className="w-full items-center">
        <AmbientBlobs mascotBox={NINO_GUIDE_STAGE_MASCOT_SIZE} />
        {/* `expression="happy"` preserva a cara que já estava na tela (default do NinoMascot),
            não escolhe pose nova — mesma leitura que a Plan fez ao migrar (#313). */}
        <NinoGuide
          testID="onboarding-nino-guide"
          variant="stage"
          expression="happy"
          message={t('onboarding.nino.speech')}
          morph={leaving}
        />
      </View>
      <View style={{ flex: MIDDLE_SPACER_FLEX }} />
      <Animated.View className="w-full items-center" style={ctaStyle}>
        <View className="w-full">
          <CtaGlow progress={glow} />
          <Button
            testID="onboarding-nino-cta"
            variant="primary-gradient"
            title={t('onboarding.nino.cta')}
            loading={leaving}
            onPress={continueToProof}
          />
        </View>
        {/* Microcopy de confiança (spec-06 §2), literal — "leva menos de 30s" incluso.
            ⚠️ O número é LACUNA DECLARADA (§12.3): a geração leva 20-40s e o funil ainda soma
            captura, consent e permissão, então essa promessa pode não fechar. Tirá-lo é a decisão
            certa POR MÉRITO e errada POR PROCESSO — §13 diz que lacuna do §12 só fecha por decisão
            registrada do Paulo. Uma tentativa de corte foi revertida na review da #337 justamente
            por isso. Quem for fechar: leva ao gate, e troca spec §2/§12.3, direction-pack e copy
            no mesmo PR. */}
        <Text className="mt-3 text-center text-xs text-ink-soft">{t('onboarding.nino.note')}</Text>
      </Animated.View>
    </View>
  );
}

import { LinearGradient } from 'expo-linear-gradient';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';

import { colors } from '@/constants/tokens';
import { hexToRgb, type RgbColor } from '@/lib/contrast';

// O PALCO do welcome: céu e chão. Full-bleed de propósito — mora na ROTA (Onboarding/index.tsx),
// fora do `px-6 pb-6` e fora da safe area, porque luz que para na margem não é luz de ambiente, é
// um retângulo. É a linha não-construída da direção: `direction-aconchego-v2.md` §3.1 manda os
// palcos emocionais trocarem o papel chapado por gradiente quente de tela inteira, e a referência
// de acabamento da própria spec-06 §2 (Gentler Streak / Tolan) diz o que se quer disso — "o
// personagem está num LUGAR (céu em gradiente, chão sugerido), não sobre um fundo".
//
// Nada aqui é interativo e TUDO é `pointerEvents="none"`: são duas camadas absolutas cobrindo a
// tela inteira por baixo do conteúdo, e uma delas capturando toque apagaria o único trabalho que
// esta tela tem (cerca em OnboardingSteps.test.tsx).
//
// **Isto NÃO vira `Screen variant="stage"`**, e a divergência é decidida, não esquecida. O palco
// colhido é VERTICAL e de duas paradas (`Screen.tsx`, `STAGE_GRADIENT_*`), porque a colheita
// preserva o ângulo da origem dele (o reveal) — a mesma lei que rege o gradiente do `Button`. O
// welcome é DIAGONAL, de três paradas, e o ângulo vem casado com o platô frio da metade de cima e
// com o chão: herdar só o ângulo herdaria o desenho sem a medida que o sustenta. Some-se que o shell
// pinta o gradiente por baixo de uma SafeAreaView opaca, e aqui o céu precisa ficar atrás de uma
// transparente. Os dois palcos coexistem; a prova (`Onboarding/index.tsx`) usa o colhido.

// --- Céu ---------------------------------------------------------------------------------------
// Duas paradas iguais no começo NÃO são redundância: elas criam um PLATÔ FRIO na metade de cima,
// onde vive o balão do Nino. O canon do balão (`nino-guide.md` §3.1) mede que quem faz o balão
// existir é a hairline `border`, e que ela vale 5.42 de ΔE contra o papel — sobre `paper-warm` esse
// sinal encolhe. Aquecer a tela inteira teria apagado o balão em silêncio, que é exatamente o tipo
// de perda que nenhum teste de render acusa. O calor todo acontece da metade pra baixo, que é
// também onde a §3.1 o quer ("calor concentrado embaixo e à direita, como luz de fim de tarde
// entrando de lado") e onde fica o CTA. Cerca aritmética em WelcomeStage.test.tsx.
export const SKY_COLORS = [colors.background, colors.background, colors['paper-warm']] as const;
export const SKY_LOCATIONS = [0, 0.52, 1] as const;
export const SKY_START = { x: 0.25, y: 0 } as const;
export const SKY_END = { x: 0.9, y: 1 } as const;

// --- Chão --------------------------------------------------------------------------------------
/** Altura da faixa de chão, em fração da altura da tela. */
export const GROUND_HEIGHT_RATIO = 0.44;

// Horizonte que sobe da esquerda pra direita — o mesmo eixo do céu, então a luz "entra de lado"
// uma vez só em vez de duas direções brigando. `preserveAspectRatio="none"` é intencional e não é
// a regra dos blobs: blob escala uniforme porque a razão raio máx/mín É o critério dele
// (blobPaths.ts); o chão é uma faixa que tem de casar com a largura da tela, e esticar uma colina
// não a torna menos colina.
export const GROUND_PATH =
  'M 0 100 L 0 38 C 16 34, 30 26, 48 22 C 66 18, 84 13, 100 10 L 100 100 Z';

export interface GroundStop {
  readonly offset: number;
  readonly color: string;
  readonly opacity: number;
}

// Banda de luz, não rampa: o chão esquenta até ~40% e volta a CLAREAR até o rodapé. A volta existe
// por MEDIDA, não por gosto — a microcopy de confiança (`text-xs text-ink-soft`) pousa nos ~81%
// desta faixa, e `ink-soft` tem só ~5.6:1 sobre papel puro. A rampa monotônica, que é o desenho
// óbvio ("o chão esquenta pra baixo"), derrubaria um texto de 12px abaixo do AA de 4.5:1 sem mudar
// uma linha de copy e sem ninguém decidir isso. Com esta curva a medida dá 4.70:1. Cerca de duas
// pontas em WelcomeStage.test.tsx — e ela mede o gradiente interpolado, não o número escrito aqui.
export const GROUND_STOPS: readonly GroundStop[] = [
  { offset: 0, color: colors['peach-highlight'], opacity: 0.16 },
  { offset: 0.4, color: colors['peach-glow-start'], opacity: 0.3 },
  { offset: 1, color: colors['peach-highlight'], opacity: 0.06 },
];

/**
 * Onde a microcopy de confiança cai DENTRO da faixa de chão, em fração (0 = horizonte, 1 = rodapé).
 * Conta num 393×852: a faixa começa em y≈477 (852 × (1 − 0.44)) e o texto assenta em y≈780
 * (rodapé 852 − safe area 34 − `pb-6` 24 − a própria linha) ⇒ (780 − 477) / 375 ≈ 0.81.
 * É o ponto que a cerca de contraste mede; telas mais altas empurram o texto para MAIS claro
 * (a banda já voltou a clarear), então 0.81 é o pior caso, não a média.
 */
export const MICROCOPY_GROUND_BAND = 0.81;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * A cor e o alfa efetivos do chão numa fração da faixa — a mesma interpolação que o motor de
 * render faz entre os `<Stop>`. Existe como função pura para que a cerca de contraste MEÇA o
 * gradiente em vez de repetir um número escrito à mão; cerca que só afirma "o alfa é 0.26" passa
 * com qualquer valor, acessível ou não.
 */
export function groundStopAt(fraction: number): { color: RgbColor; opacity: number } {
  const clamped = Math.min(1, Math.max(0, fraction));
  const upperIndex = GROUND_STOPS.findIndex((stop) => stop.offset >= clamped);
  const upper = GROUND_STOPS[upperIndex === -1 ? GROUND_STOPS.length - 1 : upperIndex];
  const lower = GROUND_STOPS[Math.max(0, (upperIndex === -1 ? GROUND_STOPS.length : upperIndex) - 1)];
  const span = upper.offset - lower.offset;
  const t = span === 0 ? 0 : (clamped - lower.offset) / span;
  const [lr, lg, lb] = hexToRgb(lower.color);
  const [ur, ug, ub] = hexToRgb(upper.color);

  return {
    color: [lerp(lr, ur, t), lerp(lg, ug, t), lerp(lb, ub, t)] as const,
    opacity: lerp(lower.opacity, upper.opacity, t),
  };
}

/** Céu em gradiente + chão de papel, atrás da tela inteira do welcome. */
export function WelcomeStage() {
  const { width, height } = useWindowDimensions();
  const groundHeight = Math.round(height * GROUND_HEIGHT_RATIO);

  return (
    <View
      testID="welcome-stage"
      pointerEvents="none"
      style={{ position: 'absolute', inset: 0 }}
    >
      <LinearGradient
        testID="welcome-sky"
        colors={SKY_COLORS as unknown as [string, string, string]}
        locations={SKY_LOCATIONS as unknown as [number, number, number]}
        start={SKY_START}
        end={SKY_END}
        style={{ position: 'absolute', inset: 0 }}
      />
      <Svg
        testID="welcome-ground"
        width={width}
        height={groundHeight}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ position: 'absolute', left: 0, bottom: 0 }}
      >
        <Defs>
          <SvgLinearGradient id="welcome-ground-fill" x1="0" y1="0" x2="0" y2="1">
            {GROUND_STOPS.map((stop) => (
              <Stop
                key={stop.offset}
                offset={`${stop.offset * 100}%`}
                stopColor={stop.color}
                stopOpacity={stop.opacity}
              />
            ))}
          </SvgLinearGradient>
        </Defs>
        <Path d={GROUND_PATH} fill="url(#welcome-ground-fill)" />
      </Svg>
    </View>
  );
}

import { render } from '@testing-library/react-native';

import { colors } from '@/constants/tokens';
import { compositeOver, contrastRatio, hexToRgb } from '@/lib/contrast';

import {
  GROUND_STOPS,
  MICROCOPY_GROUND_BAND,
  SKY_COLORS,
  SKY_LOCATIONS,
  WelcomeStage,
  groundStopAt,
} from './WelcomeStage';

const AA_TEXTO_NORMAL = 4.5;

describe('WelcomeStage — o céu não pode apagar o balão', () => {
  // `nino-guide.md` §3.1 mede que quem faz o balão existir sobre o papel é a HAIRLINE, e que o
  // branco do fill contra o fundo já está no limiar da percepção. Aquecer a tela inteira teria
  // sido a decisão intuitiva desta direção — e teria apagado o balão em silêncio, porque nenhum
  // teste de render enxerga "a borda sumiu". A cerca é de duas pontas: prova que a hairline PERDE
  // contraste sobre `paper-warm`, e que por isso a metade de cima da tela é platô frio.
  const HAIRLINE = hexToRgb(colors.border);

  it('a hairline do balão perde contraste sobre paper-warm — é o defeito que o platô evita', () => {
    const sobrePapel = contrastRatio(HAIRLINE, hexToRgb(colors.background));
    const sobreQuente = contrastRatio(HAIRLINE, hexToRgb(colors['paper-warm']));

    expect(sobreQuente).toBeLessThan(sobrePapel);
  });

  it('mantém a metade de cima da tela em background puro, onde o balão vive', () => {
    expect(SKY_COLORS[0]).toBe(colors.background);
    expect(SKY_COLORS[1]).toBe(colors.background);
    expect(SKY_LOCATIONS[1]).toBeGreaterThanOrEqual(0.5);
  });

  it('não introduz cor fora dos tokens', () => {
    const doTokens = new Set(Object.values(colors));

    for (const cor of SKY_COLORS) expect(doTokens.has(cor)).toBe(true);
    for (const stop of GROUND_STOPS) expect(doTokens.has(stop.color)).toBe(true);
  });
});

describe('WelcomeStage — o chão não pode derrubar a microcopy abaixo do AA', () => {
  // `ink-soft` tem ~5.6:1 sobre papel puro, e a microcopy de confiança é `text-xs` (12px, texto
  // NORMAL para a WCAG: piso 4.5:1, não 3:1). Qualquer aquecimento do rodapé come dessa folga. A
  // cerca mede o gradiente de verdade (`groundStopAt` interpola os stops) em vez de repetir um
  // alfa escrito à mão: cerca que afirma "o alfa é 0.26" passaria com qualquer valor.
  const INK_SOFT = hexToRgb(colors['ink-soft']);
  const PAPEL_QUENTE = hexToRgb(colors['paper-warm']);

  it('mantém ink-soft em AA sobre o chão, na banda onde a microcopy pousa', () => {
    const { color, opacity } = groundStopAt(MICROCOPY_GROUND_BAND);
    const fundoEfetivo = compositeOver(color, opacity, PAPEL_QUENTE);

    expect(contrastRatio(INK_SOFT, fundoEfetivo)).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL);
  });

  it('um chão mais quente derrubaria a microcopy — prova de que o alfa é a variável certa', () => {
    const { color } = groundStopAt(MICROCOPY_GROUND_BAND);
    const fundoDemaisQuente = compositeOver(color, 0.45, PAPEL_QUENTE);

    expect(contrastRatio(INK_SOFT, fundoDemaisQuente)).toBeLessThan(AA_TEXTO_NORMAL);
  });

  // A banda de luz sobe e VOLTA a clarear no rodapé; é essa volta que compra a folga acima. A
  // rampa monotônica é o desenho óbvio — e é exatamente ela que escurece onde o texto está. A
  // ordem dos alfas é o invariante; o teste acima é quem mede a consequência.
  it('clareia de volta no rodapé em vez de escurecer até o fim', () => {
    expect(groundStopAt(1).opacity).toBeLessThan(groundStopAt(0.4).opacity);
    expect(groundStopAt(1).opacity).toBeLessThan(groundStopAt(0).opacity);
    expect(groundStopAt(0.4).opacity).toBeGreaterThan(groundStopAt(0).opacity);
  });
});

describe('WelcomeStage — camadas decorativas não capturam toque', () => {
  it('cobre a tela inteira sem interceptar o toque', async () => {
    const { getByTestId } = await render(<WelcomeStage />);

    expect(getByTestId('welcome-stage').props.pointerEvents).toBe('none');
    expect(getByTestId('welcome-sky')).toBeTruthy();
    expect(getByTestId('welcome-ground')).toBeTruthy();
  });
});

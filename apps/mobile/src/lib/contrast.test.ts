import { colors } from '@/constants/tokens';

import { compositeOver, contrastRatio, hexToRgb, relativeLuminance } from './contrast';

describe('primitivas de contraste WCAG', () => {
  it('preto sobre branco dá o extremo 21:1', () => {
    expect(contrastRatio(hexToRgb('#000000'), hexToRgb('#FFFFFF'))).toBeCloseTo(21, 0);
  });

  it('a mesma cor não tem contraste (1:1)', () => {
    expect(contrastRatio(hexToRgb('#3E3A36'), hexToRgb('#3E3A36'))).toBeCloseTo(1, 5);
  });

  it('compositeOver com alpha 1 é a própria cor de primeiro plano', () => {
    expect(compositeOver(hexToRgb('#211D1A'), 1, hexToRgb('#FFFFFF'))).toEqual([0x21, 0x1d, 0x1a]);
  });

  it('compositeOver com alpha 0 é a cor de fundo, intacta', () => {
    expect(compositeOver(hexToRgb('#211D1A'), 0, hexToRgb('#FFFFFF'))).toEqual([0xff, 0xff, 0xff]);
  });

  it('relativeLuminance do branco é 1 e do preto é 0', () => {
    expect(relativeLuminance(hexToRgb('#FFFFFF'))).toBeCloseTo(1, 5);
    expect(relativeLuminance(hexToRgb('#000000'))).toBeCloseTo(0, 5);
  });
});

// #284: o card de identidade e o de aniversário (PetShareCard.tsx) desenham um scrim `bg-night/NN`
// por baixo de texto claro (token `background`), sobre um retrato ARBITRÁRIO — a cor do pet foge
// do nosso controle,
// então "o scrim é escuro" não garante nada sozinho. O pior caso é o retrato mais claro possível
// (branco puro): é quando a composição alfa fica mais perto do texto claro por cima e o contraste
// mais colapsa. Medido no PR #280 (FRIDA-CONFORMIDADE): `/25` dava só 3.46:1 sobre pelagem clara
// real — abaixo do AA de 4.5:1. Este teste é a cerca de regressão: se alguém clarear o scrim de
// volta (ou escurecer o token `background`, ou clarear `night`), ele quebra.
//
// #385: os botões "reveal-share"/"reveal-save" ERAM o outro call-site citado aqui. Eles saíram de
// cima do retrato (viraram `secondary` sobre papel), então perderam o scrim e saíram desta cerca —
// a aritmética abaixo NÃO mudou, só deixou de ter aquele consumidor. A metade-componente da cerca
// mudou de endereço junto: hoje ela mora em `PetShareCard.test.tsx`.
describe('scrim dos cards de share garante AA no pior caso (#284)', () => {
  const WHITE_PORTRAIT = hexToRgb('#FFFFFF');
  const SCRIM_COLOR = hexToRgb(colors.night);
  const TEXT_COLOR = hexToRgb(colors.background);
  const AA_NORMAL_TEXT_MIN = 4.5;

  it('bg-night/70 (valor adotado) sobre retrato branco puro atinge AA', () => {
    const worstCaseBackground = compositeOver(SCRIM_COLOR, 0.7, WHITE_PORTRAIT);
    const ratio = contrastRatio(TEXT_COLOR, worstCaseBackground);

    expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT_MIN);
  });

  it('bg-night/25 (valor antigo, removido) falhava AA no mesmo pior caso — prova do bug', () => {
    const worstCaseBackground = compositeOver(SCRIM_COLOR, 0.25, WHITE_PORTRAIT);
    const ratio = contrastRatio(TEXT_COLOR, worstCaseBackground);

    expect(ratio).toBeLessThan(AA_NORMAL_TEXT_MIN);
  });
});

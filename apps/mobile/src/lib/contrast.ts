// Cálculo de contraste WCAG 2.x — nasceu do #284 (scrim do painel de share sem AA garantido).
// Um scrim translúcido composita sobre um retrato ARBITRÁRIO (a cor do pet, não controlamos),
// então "a cor do scrim" sozinha não diz nada sobre legibilidade: o que importa é a cor
// EFETIVA depois da composição alfa, no pior caso (retrato branco puro — o que mais aproxima
// do texto/ícone claro que fica por cima, colapsando o contraste).

export type RgbColor = readonly [r: number, g: number, b: number];

/** Converte `#RRGGBB` em [r, g, b] (0–255). Lança se o formato não bater. */
export function hexToRgb(hex: string): RgbColor {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!match) {
    throw new Error(`hexToRgb: cor inválida "${hex}" (esperado #RRGGBB)`);
  }
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Composita `fg` sobre `bg` com opacidade `alpha` (0–1) — o mesmo "over" que o motor de
 * renderização faz num `bg-cor/NN` do NativeWind desenhado por cima de outra superfície.
 * Espaço sRGB gamma-encoded (0–255), que é como a tela efetivamente mistura os pixels.
 */
export function compositeOver(fg: RgbColor, alpha: number, bg: RgbColor): RgbColor {
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
  ];
}

function srgbChannelToLinear(c: number): number {
  const cs = c / 255;
  return cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
}

/** Luminância relativa WCAG (https://www.w3.org/TR/WCAG21/#dfn-relative-luminance). */
export function relativeLuminance([r, g, b]: RgbColor): number {
  const [R, G, B] = [r, g, b].map(srgbChannelToLinear);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

/** Razão de contraste WCAG entre duas cores — 1:1 (idênticas) até 21:1 (preto/branco). */
export function contrastRatio(a: RgbColor, b: RgbColor): number {
  const [L1, L2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (L1 + 0.05) / (L2 + 0.05);
}

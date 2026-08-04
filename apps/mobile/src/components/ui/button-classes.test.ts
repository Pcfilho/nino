import { colors } from '@/constants/tokens';
import { contrastRatio, hexToRgb } from '@/lib/contrast';

import {
  buttonContainer,
  buttonIconColor,
  buttonLabel,
  type ButtonVariant,
} from './button-classes';

const AA_TEXTO_NORMAL = 4.5;

describe('buttonContainer', () => {
  it('aplica a variante primary', () => {
    expect(buttonContainer('primary', false)).toContain('bg-primary');
  });
  it('aplica opacidade quando desabilitado', () => {
    expect(buttonContainer('primary', true)).toContain('opacity-50');
  });
});

// A variante `primary-gradient` (colheita do padrão que o SingleReveal.tsx já montava à mão duas
// vezes) pinta a pílula com o par canônico de ação. tokens.js é explícito sobre o risco: "texto
// grafite garante AA (~5.6:1), NUNCA branco" — e o stop inicial do gradiente é MAIS CLARO que
// `primary`, então quem trocasse o rótulo por branco "porque botão colorido pede branco" quebraria
// o contraste onde a pílula é mais clara. A cerca mede as duas pontas do gradiente, não uma.
describe('primary-gradient mantém AA nas duas pontas do gradiente', () => {
  const GRAFITE = hexToRgb(colors['primary-foreground']);

  it('grafite atinge AA sobre o começo e o fim do gradiente de ação', () => {
    expect(contrastRatio(GRAFITE, hexToRgb(colors['primary-gradient-start']))).toBeGreaterThanOrEqual(
      AA_TEXTO_NORMAL
    );
    expect(contrastRatio(GRAFITE, hexToRgb(colors.primary))).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL);
  });

  it('branco falharia no começo do gradiente — por isso o rótulo é grafite', () => {
    expect(contrastRatio(hexToRgb(colors.card), hexToRgb(colors['primary-gradient-start']))).toBeLessThan(
      AA_TEXTO_NORMAL
    );
  });

  it('mantém o fill sólido por baixo, para o gradiente nunca ser a única cor da pílula', () => {
    expect(buttonContainer('primary-gradient', false)).toContain('bg-primary');
    expect(buttonContainer('primary-gradient', false)).toContain('overflow-hidden');
  });
});

// #470: o tratamento `secondary` (fill branco + hairline) falhava WCAG 1.4.11 (limite de
// componente, piso 3:1) em TODO o app — não só nos dois botões de share que o review mediu. A
// cerca é aritmética (calcula a razão), não de identidade de cor: uma cerca que só afirma
// "border é #XYZ" passaria com qualquer tom, acessível ou não. Ela precisa provar as DUAS pontas —
// o valor novo atinge o piso, o valor antigo não — senão não prova que corrigiu nada.
describe('secondary bg-secondary+border garante 3:1 de componente (#470)', () => {
  const PAPEL = hexToRgb(colors.background);
  const CARD = hexToRgb(colors.card);
  const UI_COMPONENT_MIN = 3;

  it('border-ink-mute (valor adotado) atinge 3:1 sobre o papel e sobre o card', () => {
    const inkMute = hexToRgb(colors['ink-mute']);

    expect(contrastRatio(inkMute, PAPEL)).toBeGreaterThanOrEqual(UI_COMPONENT_MIN);
    expect(contrastRatio(inkMute, CARD)).toBeGreaterThanOrEqual(UI_COMPONENT_MIN);
  });

  it('border-border (valor antigo) falha 3:1 sobre o papel — prova do defeito medido na #470', () => {
    const border = hexToRgb(colors.border);

    expect(contrastRatio(border, PAPEL)).toBeLessThan(UI_COMPONENT_MIN);
  });

  it('bg-secondary (fill branco, inalterado) já falhava 3:1 sozinho — por isso o perímetro carrega a prova', () => {
    const secondary = hexToRgb(colors.secondary);

    expect(contrastRatio(secondary, PAPEL)).toBeLessThan(UI_COMPONENT_MIN);
  });

  it('a variante secondary do Button usa border-ink-mute, não border-border', () => {
    expect(buttonContainer('secondary', false)).toContain('border-ink-mute');
    expect(buttonContainer('secondary', false)).not.toContain('border-border');
  });
});

// `hierarquia-de-botoes.md` §1: o token `confirm` existia em tokens.js "o tempo todo, com um
// comentário descrevendo um botão que não existe em lugar nenhum" — a lei do teal (confirmação de
// cuidado em `confirm`) nunca chegou a uma tela porque a variante não existia. Esta é a porta.
describe('confirm — a variante que faltava pra lei do teal chegar numa tela', () => {
  const GRAFITE = hexToRgb(colors.foreground);
  const TEAL = hexToRgb(colors.confirm);

  it('pinta a pílula com o token confirm, e nunca com o laranja de primary', () => {
    expect(buttonContainer('confirm', false)).toContain('bg-confirm');
    expect(buttonContainer('confirm', false)).not.toContain('bg-primary');
  });

  // `confirm` e `success` têm o MESMO hex hoje, então trocar um pelo outro não muda um pixel e o
  // erro fica invisível — por isso a cerca é de NOME (qual token a variante cita), não de cor.
  it('confirm e success dividem o hex hoje: a cerca precisa ser de nome, não de valor', () => {
    expect(colors.confirm).toBe(colors.success);
    expect(buttonContainer('confirm', false)).not.toContain('bg-success');
  });

  it('o rótulo é grafite porque branco reprovaria AA sobre o teal', () => {
    expect(buttonLabel.confirm).toBe('text-foreground');
    expect(contrastRatio(GRAFITE, TEAL)).toBeGreaterThanOrEqual(AA_TEXTO_NORMAL);
    expect(contrastRatio(hexToRgb(colors.card), TEAL)).toBeLessThan(AA_TEXTO_NORMAL);
  });
});

// N2 do §4: o `lg` existe pra dar NÚMERO (56pt) ao "CTA gigante" que a spec 02 só descrevia em
// prosa. Sem altura declarada, o critério de aceite 5 ("todo botão tem 48pt") não era conferível
// pra tela dedicada — e foi assim que 7 paddings avulsos nasceram em 8 arquivos (§1 daquele doc).
describe('tamanho — dois, e só dois (N2 do §4)', () => {
  it('md é o padrão de 48pt e continua sendo o que sai sem pedir tamanho', () => {
    expect(buttonContainer('primary', false)).toContain('h-12');
    expect(buttonContainer('primary', false)).toContain('px-5');
    expect(buttonContainer('primary', false, 'md')).toBe(buttonContainer('primary', false));
  });

  it('lg é 56pt de largura cheia — a largura faz parte do tamanho, não do chamador', () => {
    const lg = buttonContainer('primary', false, 'lg');

    expect(lg).toContain('h-14');
    expect(lg).toContain('px-6');
    expect(lg).toContain('w-full');
    expect(lg).not.toContain('h-12');
  });
});

// N1 do §4: decisão nova, não conserto — MUDA PIXEL em telas já aprovadas (os 15 `variant="ghost"`
// do app). O argumento do doc é de hierarquia (ghost laranja ao lado de um primary preenchido lê
// como um segundo CTA laranja, achado do #280); a medição abaixo achou o segundo argumento, que a
// N1 não citava: o rótulo laranja sobre o papel reprovava AA.
describe('ghost perde o laranja (N1 do §4)', () => {
  const PAPEL = hexToRgb(colors.background);

  it('o rótulo é foreground, não mais primary', () => {
    expect(buttonLabel.ghost).toBe('text-foreground');
    expect(buttonLabel.ghost).not.toBe('text-primary');
  });

  it('o valor antigo reprovava AA sobre o papel; o novo passa com folga', () => {
    expect(contrastRatio(hexToRgb(colors.primary), PAPEL)).toBeLessThan(AA_TEXTO_NORMAL);
    expect(contrastRatio(hexToRgb(colors.foreground), PAPEL)).toBeGreaterThanOrEqual(
      AA_TEXTO_NORMAL
    );
  });
});

// Os dois mapas são paralelos e podem divergir em silêncio: o rótulo é classe Tailwind, o ícone é
// hex cru (SFSymbol tinta por `color`). Uma variante nova que só atualize um dos dois renderiza
// ícone de uma cor e texto de outra, e nada quebra. A cerca varre TODAS as variantes de propósito
// — inclusive as que ainda não existem.
describe('ícone e rótulo não podem divergir de cor', () => {
  const HEX_DO_ROTULO: Record<string, string> = {
    'text-primary-foreground': colors['primary-foreground'],
    'text-foreground': colors.foreground,
  };

  it('cada variante tinta o SFSymbol com o hex exato por trás da classe do rótulo', () => {
    const variantes = Object.keys(buttonLabel) as ButtonVariant[];

    expect(variantes).toHaveLength(5);
    for (const variante of variantes) {
      expect(HEX_DO_ROTULO[buttonLabel[variante]]).toBeDefined();
      expect(buttonIconColor[variante]).toBe(HEX_DO_ROTULO[buttonLabel[variante]]);
    }
  });
});

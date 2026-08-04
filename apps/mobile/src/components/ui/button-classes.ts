import { cn } from '@/lib/cn';
import { colors } from '@/constants/tokens';

export type ButtonVariant = 'primary' | 'primary-gradient' | 'confirm' | 'secondary' | 'ghost';

/** `md` é o botão de todo dia; `lg` é o gesto único e grande de uma tela dedicada. */
export type ButtonSize = 'md' | 'lg';

const byVariant: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  // Colheita, não invenção (lei do DS por colheita): a pílula com o gradiente canônico de ação
  // (`primary-gradient-start` → `primary`, o par que tokens.js já reserva dizendo "CTAs futuros
  // reaproveitam") já existia DUAS vezes montada à mão no SingleReveal.tsx, aprovada no gate. O
  // `bg-primary` continua aqui de propósito: é o fundo por baixo do `<LinearGradient>`, então um
  // ambiente sem o gradiente nativo cai numa pílula laranja sólida, nunca numa pílula vazia.
  // O ÂNGULO do gradiente é o mesmo do original colhido (horizontal, 0,0 → 1,0) e não o eixo
  // diagonal da luz do welcome: quando o SingleReveal adotar a variante, ele não pode mudar de
  // aparência sem ninguém decidir isso. Divergência gratuita entre a colheita e a origem é
  // exatamente a deriva que a lei existe pra evitar.
  'primary-gradient': 'bg-primary overflow-hidden',
  // `confirm` é a porta que faltava: `hierarquia-de-botoes.md` §1 mediu que o token existe em
  // tokens.js desde sempre — com o comentário "botão de confirmar (texto grafite)" descrevendo um
  // botão que não existia — e que por isso a lei do teal "nunca chegou a uma tela".
  // O rótulo grafite não é gosto: branco sobre o teal mede 2,26:1 e reprova; grafite mede 4,99:1 e
  // passa AA com pouca folga (cerca aritmética em `button-classes.test.ts`).
  // `confirm` e `success` têm HOJE o mesmo hex e não devem ser trocados um pelo outro: `confirm` é
  // ação (superfície que carrega rótulo, presa ao contraste), `success` é estado (dot/chip, sem
  // texto em cima). No dia em que o botão escurecer por acessibilidade, só o `confirm` se move.
  confirm: 'bg-confirm',
  // #470: `border-border` (#E8E0D6) sobre `background` (#FBF7F2) mede 1.23:1 — abaixo do piso
  // WCAG 1.4.11 de 3:1 pra limite de componente. `border-border` continua correto pra hairline
  // decorativo (card/input/divisor); botão é CONTROLE e precisa de perímetro identificável.
  // `ink-mute` é token existente (já usado como texto grande/decorativo) reaproveitado aqui como
  // borda: 3.58:1 sobre `background` e 3.82:1 sobre `card`, ambos ≥3:1. Cerca:
  // `apps/mobile/src/components/ui/button-classes.test.ts`.
  secondary: 'bg-secondary border border-ink-mute',
  ghost: 'bg-transparent',
};

// N2 do §4 de `docs/design/components/hierarquia-de-botoes.md`: dois tamanhos, e só dois — o `lg`
// existe pra dar NÚMERO (56pt) ao "CTA gigante" que a spec 02 só descrevia em prosa, e prosa não é
// conferível. `w-full` faz parte da definição do `lg`, não é decoração do chamador: ele é o gesto
// único de uma tela dedicada, e um `lg` que não ocupa a largura vira só um botão mais alto.
const bySize: Record<ButtonSize, string> = {
  md: 'h-12 px-5',
  lg: 'h-14 w-full px-6',
};

export function buttonContainer(
  variant: ButtonVariant,
  disabled: boolean,
  size: ButtonSize = 'md'
): string {
  return cn(
    'flex-row items-center justify-center rounded-pill',
    bySize[size],
    byVariant[variant],
    disabled && 'opacity-50'
  );
}

export const buttonLabel: Record<ButtonVariant, string> = {
  primary: 'text-primary-foreground',
  'primary-gradient': 'text-primary-foreground',
  confirm: 'text-foreground',
  secondary: 'text-foreground',
  // N1 do §4 de `hierarquia-de-botoes.md`, executada aqui: era `text-primary`. Num screen que já
  // tem um `primary` preenchido, um ghost laranja lê como um SEGUNDO CTA laranja — o achado do
  // #280 (gradiente laranja + saída em texto laranja na mesma tela). MUDA PIXEL em telas já
  // aprovadas: os 15 `variant="ghost"` do app passam de laranja a grafite.
  // E medindo pra escrever a cerca apareceu um motivo que a N1 não citava: `primary` sobre o papel
  // mede 2,06:1 — o rótulo ghost REPROVAVA AA (4,5:1) em todas as 15 telas. `foreground` dá
  // 10,57:1. A decisão era de hierarquia; o defeito também era de legibilidade.
  ghost: 'text-foreground',
};

// SFSymbol tinta via `color` (não className/PlatformColor) — precisa do valor hex real por trás
// de cada `buttonLabel`, não só da classe Tailwind equivalente. Os dois mapas são paralelos e
// podem divergir em silêncio (ícone de uma cor, rótulo de outra); a cerca que prova o par para
// TODAS as variantes está em `button-classes.test.ts`.
export const buttonIconColor: Record<ButtonVariant, string> = {
  primary: colors['primary-foreground'],
  'primary-gradient': colors['primary-foreground'],
  confirm: colors.foreground,
  secondary: colors.foreground,
  ghost: colors.foreground,
};

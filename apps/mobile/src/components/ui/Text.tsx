import { Text as RNText, type TextProps } from 'react-native';
import { cn } from '@/lib/cn';

// Aconchego Morno (#223): Quicksand nos headings/ênfase, Nunito Sans no corpo — decidido pelo
// PESO já presente no className, não pelo tamanho (confirmado em
// docs/design/prototypes/aconchego-morno-v2-final.html: até rótulos pequenos com font-bold usam
// Quicksand). Resolver aqui, no Text base, é o que evita caçar font-family tela a tela — cada
// tela já espalha font-bold/font-semibold, só faltava a família certa por trás.
function resolveFontFamily(className: string): string {
  if (/\bfont-(extrabold|bold)\b/.test(className)) return 'Quicksand_700Bold';
  if (/\bfont-semibold\b/.test(className)) return 'Quicksand_600SemiBold';
  if (/\bfont-medium\b/.test(className)) return 'NunitoSans_600SemiBold';
  return 'NunitoSans_400Regular';
}

/** Papel tipográfico (`docs/design/padroes-de-tela.md` §4) — o papel, não a grafia. */
export type TextRole = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

// §4: a escala 28/22/17/15/12 NÃO muda (ela é cercada por `check-arbitrary-font-size.js` e
// `spec-type-scale.py`); o que entra é o nome do papel, porque "isto é um título" existia em
// cinco grafias diferentes. Nenhum role declara fontFamily de propósito: a família sai do PESO
// (`resolveFontFamily`, decisão do #223) e os pesos abaixo foram escolhidos para produzir a
// família certa por consequência — mexer num peso aqui muda a família junto, e é para mudar.
const ROLE_CLASSES: Record<TextRole, string> = {
  display: 'text-3xl font-bold',
  title: 'text-2xl font-bold',
  heading: 'text-xl font-semibold',
  body: 'text-base',
  label: 'text-sm font-medium',
  caption: 'text-xs text-ink-soft',
};

/**
 * O `role` daqui é TIPOGRÁFICO e sombreia de propósito o `role` de acessibilidade do RN: o tipo
 * `Role` do RN inclui 'heading', 'form', 'list', 'none'…, então uma interseção com `TextRole`
 * colapsaria para 'heading' só — o único valor comum aos dois — e os outros cinco papéis
 * deixariam de compilar. Quem precisa de papel de acessibilidade usa `accessibilityRole`, que
 * segue intacto no `...rest`.
 */
export type NinoTextProps = Omit<TextProps, 'role'> & {
  className?: string;
  role?: TextRole;
};

export function Text({ className, style, role, ...rest }: NinoTextProps) {
  // Ordem: `cn()` é twMerge, e em twMerge o ÚLTIMO conflitante vence. O role entra ANTES do
  // className porque ele é DEFAULT, não lei (§4: "role só define o default; className continua
  // vencendo") — inverter a ordem faria `<Text role="heading" className="text-2xl">` renderizar
  // 17pt, e nenhum tipo nem teste de tela mostraria isso.
  const merged = cn('text-foreground', role && ROLE_CLASSES[role], className);
  return <RNText className={merged} style={[{ fontFamily: resolveFontFamily(merged) }, style]} {...rest} />;
}

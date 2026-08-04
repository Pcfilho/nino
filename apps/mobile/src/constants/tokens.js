// FONTE ÚNICA de design tokens — "Aconchego Morno" (ver memory nino-design-direction +
// docs/research/petshop-vet-crm.md §II.10/VI). Cores só daqui (regra do CLAUDE.md).
// CommonJS p/ o tailwind.config.js (require) e o TS (import).
const colors = {
  // --- Superfícies ---
  background: '#FBF7F2', // Papel · fundo
  'paper-warm': '#F5ECE0', // fim do gradiente festivo do fundo (par: background → paper-warm) —
  // reveal do avatar (spec-01 §2b); reutilizável em telas de "gerando"/aniversário
  foreground: '#3E3A36', // Grafite · texto principal
  card: '#FFFFFF', // Branco · cards

  // --- Ação primária (CTA) — texto grafite garante AA (~5.6:1), nunca branco ---
  primary: '#ED9C68', // action-orange
  'primary-foreground': '#3E3A36',

  // --- Secundária / muted ---
  secondary: '#FFFFFF', // botão/superfície secundária (com borda)
  'secondary-foreground': '#3E3A36',
  muted: '#F1ECE4', // superfície suave
  'muted-foreground': '#6E665E', // Fumaça-forte · captions (AA ~5.6:1)

  // --- Acento de marca ---
  accent: '#F5B895', // brand-peach · identidade (não usar como cor de texto sobre claro)
  'accent-foreground': '#3E3A36',

  // --- Linhas e estados ---
  border: '#E8E0D6', // hairline quente
  destructive: '#D9695A', // erro · vermelho suave da paleta
  success: '#6BBBA7', // confirm/menta · "em dia"

  // --- Tokens de marca nomeados (espelham o Design System) ---
  'brand-peach': '#F5B895', // identidade/mascote/superfícies — NÃO é botão
  mint: '#7FC8B8', // estado "em dia"/saúde — acento
  'mint-soft': '#EAF2E6', // tom verde-sálvia pálido do protótipo (card do Nino feliz, #227) —
  // reaproveitável pelo disclaimer verde do Dr. Pet (#229), mesma família "informação de confiança"
  // Par de stops do gradient do card "Nino feliz" (linear-gradient(120deg, ...) nos protótipos
  // aconchego-morno-v1/v2-final.html) — núcleo emocional é "quente/opaco" (nota
  // design-liquid-glass-nino-g), então isso NUNCA vira tintColor de GlassView, só fundo sólido.
  'mint-glow-start': '#EEF4EA',
  'mint-glow-end': '#E4EFDD',
  // Par de stops do header do cartão de identidade (linear-gradient(120deg, ...) no protótipo
  // aconchego-morno-v2-final.html:263, mockup "RG/Carteirinha", #228) — mesmo ângulo do gradient
  // acima, família visual "documento colecionável".
  'peach-glow-start': '#F8C2A0',
  'peach-glow-end': '#F2A57B',
  // Centro claro do GLOW AMBIENTE do reveal — radial que vai até TRANSPARENTE, sem par de cor no
  // fim. Era "o centro do radial do disco de palco (par com brand-peach)", e o disco morreu na
  // emenda Aconchego v2 (2026-07-21, gate do Paulo): o #285 tirou o disco do código e este
  // comentário vinha junto, descrevendo uma peça que não existe mais. Registrar aqui porque o
  // #285 nasceu exatamente de o código não ter sabido de uma decisão — deixar o token ao lado
  // ainda não sabendo seria repetir o defeito num arquivo diferente.
  // Renomeado de "peach-glow-start" pra evitar colisão de nome com o par acima (RG, #237): mesmo
  // prefixo, tokens distintos — radial de highlight ≠ gradiente de header.
  'peach-highlight': '#F9CFAE',
  confirm: '#6BBBA7', // botão de confirmar (texto grafite)
  sage: '#A8C3A0', // Sálvia · calma
  // Texto + ícone sobre `mint-soft` (disclaimer CFMV do Dr. Pet, #229 — direção da Frida/Design
  // Director): um token só, reaproveitado pros dois usos, AA sobre `mint-soft`. Valor do
  // protótipo (#5E7A57) media 4.17:1 sobre #EAF2E6 — abaixo do AA de 4.5:1 pra texto normal
  // (disclaimer é 12px = normal, não "large text"). Sherlock (review PR #244) escureceu o MESMO
  // matiz ~6% até 4.60:1, visualmente indistinguível no tamanho renderizado — mantém a intenção
  // de design sem regredir acessibilidade num texto regulatório (CFMV).
  'sage-ink': '#587352',
  night: '#211D1A', // fundo dark
  // #284: scrim `night` sobre retrato ARBITRÁRIO (cor do pet foge do nosso controle) — o piso
  // de opacidade pra texto/ícone claro por cima é /70 (não /25, que falhava AA no pior caso:
  // retrato branco puro). Ver apps/mobile/src/lib/contrast.test.ts.
  'ink-soft': '#6E665E', // captions AA
  'ink-mute': '#8A8178', // Fumaça · só texto grande/decorativo
  // Stop inicial do gradiente canônico de ação (linear-gradient(135deg,#F3B083,#ED9C68) no
  // protótipo) — usado hoje na bolha do usuário do Dr. Pet (#229), nome genérico de propósito:
  // CTAs futuros reaproveitam. Stop final já existe como `primary`.
  'primary-gradient-start': '#F3B083',
};
const radius = {
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '22px',
  card: '22px', // raio padrão dos cards
  pill: '9999px', // botões
};

// Fonte única de tipografia "Aconchego Morno" (#223) — Quicksand nos headings/ênfase, Nunito
// Sans no corpo (confirmado por docs/design/prototypes/aconchego-morno-v2-final.html: a
// família muda pelo PESO do texto, não pelo tamanho — até rótulos pequenos com font-bold usam
// Quicksand). `fontFamily` aqui é só o escape hatch explícito (classe font-quicksand/font-nunito);
// a resolução automática por peso vive em src/components/ui/Text.tsx.
const fontFamily = {
  quicksand: ['Quicksand_600SemiBold'],
  nunito: ['NunitoSans_400Regular'],
};

// Escala 28/22/17/15/12 da spec, mapeada nos 7 tiers de text-* que as telas já usam — sem
// precisar caçar tela a tela. xl/lg/base convergem pra 17 (mesmo padrão do Apple HIG, onde
// Headline e Body dividem o tamanho e só o peso/família diferem).
const fontSize = {
  '3xl': ['28px', { lineHeight: '34px' }],
  '2xl': ['22px', { lineHeight: '28px' }],
  xl: ['17px', { lineHeight: '22px' }],
  lg: ['17px', { lineHeight: '22px' }],
  base: ['17px', { lineHeight: '22px' }],
  sm: ['15px', { lineHeight: '20px' }],
  xs: ['12px', { lineHeight: '16px' }],
};

module.exports = { colors, radius, fontFamily, fontSize };

const colors = {
  background: '#FBF7F2',
  'paper-warm': '#F5ECE0',
  foreground: '#3E3A36',
  card: '#FFFFFF',

  primary: '#ED9C68',
  'primary-foreground': '#3E3A36',

  secondary: '#FFFFFF',
  'secondary-foreground': '#3E3A36',
  muted: '#F1ECE4',
  'muted-foreground': '#6E665E',

  accent: '#F5B895',
  'accent-foreground': '#3E3A36',

  border: '#E8E0D6',
  destructive: '#D9695A',
  success: '#6BBBA7',

  'brand-peach': '#F5B895',
  mint: '#7FC8B8',
  'mint-soft': '#EAF2E6',
  'mint-glow-start': '#EEF4EA',
  'mint-glow-end': '#E4EFDD',
  'peach-glow-start': '#F8C2A0',
  'peach-glow-end': '#F2A57B',
  'peach-highlight': '#F9CFAE',
  confirm: '#6BBBA7',
  sage: '#A8C3A0',
  'sage-ink': '#587352',
  night: '#211D1A',
  'ink-soft': '#6E665E',
  'ink-mute': '#8A8178',
  'primary-gradient-start': '#F3B083',
};
const radius = {
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '22px',
  card: '22px',
  pill: '9999px',
};

const fontFamily = {
  quicksand: ['Quicksand_600SemiBold'],
  nunito: ['NunitoSans_400Regular'],
};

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

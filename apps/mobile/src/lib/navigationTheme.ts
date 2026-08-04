import { DefaultTheme } from 'expo-router';

import { colors } from '@/constants/tokens';

// Tema nativo explícito no ThemeProvider (#157) — o app não tem dark mode implementado ainda
// (Aconchego Morno é sempre claro hoje), mas sem um tema forçado o native-stack usa o esquema
// de cor do SISTEMA no primeiro paint do header, antes do JS resolver qualquer coisa — isso
// causa o flicker de header em dark mode que a pesquisa da #157 registrou. Forçar os tokens
// aqui garante o header nativo já nascer com a cor certa, independente do tema do SO.
export const ninoNavigationTheme: typeof DefaultTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.card,
    text: colors.foreground,
    border: colors.border,
    notification: colors.destructive,
  },
};

/**
 * Acesso tipado às cores e raios da marca, derivados da fonte única de
 * design tokens (`./tokens.js`). Tokens.js é CommonJS para ser compartilhado
 * com o tailwind.config.js (require) e com o TS (import).
 */

import tokens from './tokens.js';

/** Cores da marca derivadas da fonte única de tokens (tokens.js). */
export const colors = tokens.colors;
/** Raios de borda derivados da fonte única de tokens (tokens.js). */
export const radius = tokens.radius;
export type ThemeColors = typeof colors;

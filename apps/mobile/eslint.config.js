// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // docs/examples (demo) e modules/ (fragmentos de template) têm imports que só
    // resolvem depois de aplicados pelo wizard — fora do lint/tsc do repo-template.
    ignores: ['dist/*', 'docs/**', 'modules/**'],
  },
  {
    rules: {
      // Reanimated usa o padrão idiomático `sharedValue.value = ...` (worklets),
      // que o react-hooks/immutability (regras do React Compiler) marca como
      // falso-positivo. Reanimated é base da stack, então desligamos a regra.
      'react-hooks/immutability': 'off',
      // O React Compiler NÃO transforma o código (não está no babel.config.js) — só as regras de
      // lint rodam. `preserve-manual-memoization` então dá falso-positivo em memoização manual
      // (que aqui é necessária, ex.: BillingProvider). Desligamos junto com `immutability`.
      'react-hooks/preserve-manual-memoization': 'off',
      // Falso-positivo com o default export do i18next (`i18n.use(...)`).
      'import/no-named-as-default-member': 'off',
    },
  },
  {
    // Testes usam require() após jest.mock (hoisting) e mocks no corpo do módulo.
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'import/first': 'off',
    },
  },
  {
    // jest.setup.js roda no ambiente do Jest (global `jest`).
    files: ['jest.setup.js'],
    languageOptions: { globals: { jest: 'readonly' } },
  },
  {
    // Scripts de build/wizard rodam no Node (process/console globais).
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
]);

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  // `eval/` entra aqui porque o eval clínico do Dr. Pet vivia fora de qualquer suíte: ninguém
  // percebeu por meses que ele não rodava (#477). A cerca mora ao lado do que ela cerca.
  testMatch: ['<rootDir>/src/**/*.spec.ts', '<rootDir>/eval/**/*.spec.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
  },
};

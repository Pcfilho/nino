jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));

process.env.APP_CHECK_ENABLED = 'false';
process.env.GENERATION_MODE = 'stub';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

describe('grafo de módulos da aplicação', () => {
  it('o AppModule monta: todo provider exportado pertence ao módulo que o exporta', async () => {
    const app = await NestFactory.create(AppModule, {
      preview: true,
      abortOnError: false,
      logger: false,
    });

    await app.close();
  });
});

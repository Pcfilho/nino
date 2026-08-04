// Mesmo par de mocks que `generation-errors.integration.spec.ts` já usa, e pelo mesmo motivo
// mecânico: `firebase-admin/app-check` arrasta `jwks-rsa` → `jose`, que é ESM e o transform desta
// suíte só cobre `.ts`. Não enfraquece a cerca — o que ela afere é o GRAFO, não o App Check.
jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));

// O MENOR env que faz o grafo montar. Não é configuração de verdade nem quer ser: o que esta cerca
// afere é a forma do grafo, e amarrá-la ao env real a faria cair por motivo errado (env torto na
// máquina de alguém) e passar a mentir sobre o que garante.
process.env.APP_CHECK_ENABLED = 'false';
process.env.GENERATION_MODE = 'stub';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

/**
 * O GRAFO DE MÓDULOS SÓ É VALIDADO NO BOOT — e até aqui nada neste repo o exercitava.
 *
 * Foi assim que a `PetsModule` passou a reexportar o token `STORAGE`, que pertence à
 * `GenerationModule`: os 390 testes ficaram verdes (cada spec instancia o serviço direto, com
 * mock, e nunca monta módulo), a imagem subiu no Cloud Build, e o contêiner morreu no `exit(1)`
 * com `UnknownExportException`. Quem descobriu foi o Cloud Run, no rollout.
 *
 * `preview: true` monta o grafo e NÃO instancia provider nenhum — é o modo do Nest feito para
 * isto. Por isso esta cerca não precisa de banco, de secret nem de rede: ela erra rápido no erro
 * ESTRUTURAL (export de provider que não é do módulo, dependência sem quem a proveja, ciclo) e
 * fica de fora do que é comportamento, que é assunto dos outros specs.
 */
describe('grafo de módulos da aplicação', () => {
  it('o AppModule monta: todo provider exportado pertence ao módulo que o exporta', async () => {
    // `abortOnError: false` porque o padrão do Nest é `process.exit(1)` dentro do `exceptions-zone`
    // — o jest reportaria "process.exit called with 1" e engoliria a mensagem que diz O QUE quebrou.
    const app = await NestFactory.create(AppModule, {
      preview: true,
      abortOnError: false,
      logger: false,
    });

    await app.close();
  });
});

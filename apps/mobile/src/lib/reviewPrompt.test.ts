const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
}));

import type {
  hasPromptedForReview as HasPromptedForReview,
  markPromptedForReview as MarkPromptedForReview,
} from './reviewPrompt';

// `cached` vive no closure do módulo — precisa de um require() novo por teste (mesmo padrão do
// anonSession.test.ts) pra provar persistência vs. cache em memória de forma isolada.
function freshReviewPrompt(): {
  hasPromptedForReview: typeof HasPromptedForReview;
  markPromptedForReview: typeof MarkPromptedForReview;
} {
  jest.resetModules();
  return require('./reviewPrompt');
}

describe('reviewPrompt', () => {
  beforeEach(() => {
    mockStore.clear();
  });

  it('retorna false quando o review nunca foi pedido nesta instalação', async () => {
    const { hasPromptedForReview } = freshReviewPrompt();

    expect(await hasPromptedForReview()).toBe(false);
  });

  it('marca e persiste que o review já foi pedido', async () => {
    const { hasPromptedForReview, markPromptedForReview } = freshReviewPrompt();

    await markPromptedForReview();

    expect(mockStore.get('nino_review_prompted_v1')).toBe('true');
    expect(await hasPromptedForReview()).toBe(true);
  });

  it('reusa o valor persistido entre instâncias novas do módulo (sobrevive ao reload do bundle)', async () => {
    await freshReviewPrompt().markPromptedForReview();

    expect(await freshReviewPrompt().hasPromptedForReview()).toBe(true);
  });

  it('não reconsulta o AsyncStorage a cada chamada (cache em memória)', async () => {
    const { hasPromptedForReview } = freshReviewPrompt();

    await hasPromptedForReview();
    mockStore.set('nino_review_prompted_v1', 'true');

    expect(await hasPromptedForReview()).toBe(false);
  });
});

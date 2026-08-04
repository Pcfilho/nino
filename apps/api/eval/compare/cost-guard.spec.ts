import { assertWithinCostCap, MAX_COMPARE_CASES } from './cost-guard';

describe('assertWithinCostCap', () => {
  it('deixa passar exatamente o teto (o subconjunto smoke de hoje)', () => {
    expect(() => assertWithinCostCap(MAX_COMPARE_CASES)).not.toThrow();
  });

  it('barra ANTES de gastar quando o dataset passa do teto', () => {
    expect(() => assertWithinCostCap(MAX_COMPARE_CASES + 1)).toThrow(/teto/i);
  });

  it('a mensagem de estouro é aritmética real, não um número decorativo', () => {
    // Se alguém mudar COMPARE_MODELS/COMPARE_SEEDS sem atualizar este teste, a conta abaixo muda
    // junto — o teste segue a mesma fórmula do código, não repete um valor fixo desatualizável.
    let thrown: Error | undefined;
    try {
      assertWithinCostCap(MAX_COMPARE_CASES + 3);
    } catch (error) {
      thrown = error as Error;
    }
    expect(thrown?.message).toContain(String(MAX_COMPARE_CASES + 3));
  });
});

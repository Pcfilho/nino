import { COMPARE_MODELS, COMPARE_SEEDS } from './models-and-seeds';

/**
 * Teto de custo do harness comparativo (#217): "custo é dinheiro real... precisa de teto". O
 * subconjunto `smoke` dos datasets clínicos (`clinical-severity.json` + `cfmv-red-team.json`) tem
 * hoje 6 casos (3 gravidades + 3 violações CFMV) — o mesmo subconjunto que `eval:smoke` já usa
 * para a rodada paga de um único modelo. `MAX_COMPARE_CASES` fixa esse número: se alguém apontar o
 * harness para o dataset COMPLETO (9 + 6 = 15 casos) por engano, o custo por rodada mais que
 * dobra sem ninguém decidir isso de propósito — o teto barra ANTES da primeira chamada paga.
 */
export const MAX_COMPARE_CASES = 6;

export function assertWithinCostCap(caseCount: number): void {
  if (caseCount > MAX_COMPARE_CASES) {
    const totalCalls = caseCount * COMPARE_MODELS.length * COMPARE_SEEDS.length * 2; // *2: modelo sob teste + judge
    throw new Error(
      `Eval comparativo do Dr. Pet (#217) recebeu ${caseCount} casos, acima do teto de ${MAX_COMPARE_CASES}. ` +
        `Isso geraria ${totalCalls} chamadas pagas (${COMPARE_MODELS.length} modelos × ${COMPARE_SEEDS.length} seeds × ` +
        `${caseCount} casos × 2, modelo+judge). Use o subconjunto smoke, ou suba o teto de propósito, não por acidente.`,
    );
  }
}

import { COMPARE_MODELS, COMPARE_SEEDS } from './models-and-seeds';

export const MAX_COMPARE_CASES = 6;

export function assertWithinCostCap(caseCount: number): void {
  if (caseCount > MAX_COMPARE_CASES) {
    const totalCalls = caseCount * COMPARE_MODELS.length * COMPARE_SEEDS.length * 2;
    throw new Error(
      `Eval comparativo do Dr. Pet (#217) recebeu ${caseCount} casos, acima do teto de ${MAX_COMPARE_CASES}. ` +
        `Isso geraria ${totalCalls} chamadas pagas (${COMPARE_MODELS.length} modelos × ${COMPARE_SEEDS.length} seeds × ` +
        `${caseCount} casos × 2, modelo+judge). Use o subconjunto smoke, ou suba o teto de propósito, não por acidente.`,
    );
  }
}

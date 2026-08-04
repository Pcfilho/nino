/**
 * Os marcos de vínculo. Espelham `MILESTONES` de
 * `apps/api/src/modules/nino-evolution/nino-evolution.service.ts` — quem DECIDE o marco é o
 * backend (`milestone`/`nextMilestone` vêm no contrato), e esta lista existe só para desenhar a
 * trilha inteira, incluindo os degraus que ainda não chegaram. Divergir dela não muda o marco
 * atual; muda só quantos degraus a tela mostra.
 */
export const MILESTONES = [1, 7, 21, 50] as const;

export interface MilestoneStep {
  count: number;
  /** Já alcançado — a trilha só anda para frente (ADR 0007: acumulador, nunca barra que esvazia). */
  reached: boolean;
  /** O degrau imediatamente à frente, quando existe. */
  next: boolean;
}

export function milestoneTrailFrom(careCount: number, nextMilestone: number | null): MilestoneStep[] {
  return MILESTONES.map((count) => ({
    count,
    reached: careCount >= count,
    next: nextMilestone === count,
  }));
}

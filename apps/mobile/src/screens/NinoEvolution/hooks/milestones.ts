export const MILESTONES = [1, 7, 21, 50] as const;

export interface MilestoneStep {
  count: number;
  reached: boolean;
  next: boolean;
}

export function milestoneTrailFrom(careCount: number, nextMilestone: number | null): MilestoneStep[] {
  return MILESTONES.map((count) => ({
    count,
    reached: careCount >= count,
    next: nextMilestone === count,
  }));
}

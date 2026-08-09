export const COMPARE_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'] as const;
export type CompareModel = (typeof COMPARE_MODELS)[number];

export const COMPARE_SEEDS = [1, 2] as const;
export type CompareSeed = (typeof COMPARE_SEEDS)[number];

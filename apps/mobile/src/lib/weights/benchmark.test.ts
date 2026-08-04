import { weightBenchmark, weightTrend } from '@nino/shared';

describe('weight benchmark', () => {
  it('uses the static species and size reference', () => {
    expect(weightBenchmark('dog', 'medium')).toEqual({ minKg: 10, maxKg: 25 });
    expect(weightBenchmark('cat', 'small')).toEqual({ minKg: 2, maxKg: 4 });
  });

  it('classifies variation only above five percent', () => {
    const base = { measuredAt: '2026-06-01' };
    expect(weightTrend([{ ...base, weightKg: 10 }, { measuredAt: '2026-07-01', weightKg: 10.4 }])).toBe('stable');
    expect(weightTrend([{ ...base, weightKg: 10 }, { measuredAt: '2026-07-01', weightKg: 11 }])).toBe('gaining');
    expect(weightTrend([{ ...base, weightKg: 10 }, { measuredAt: '2026-07-01', weightKg: 9 }])).toBe('losing');
  });
});

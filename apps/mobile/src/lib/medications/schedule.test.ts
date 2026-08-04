import { medicationTimesForDate } from '@nino/shared';

const medication = {
  active: true,
  startsAt: '2026-07-19',
  endsAt: '2026-07-25',
  times: ['20:00', '08:00'],
};

describe('medication schedule', () => {
  it('sorts occurrences and converts local wall time to UTC', () => {
    expect(medicationTimesForDate(medication, '2026-07-19', 180)).toEqual([
      '2026-07-19T11:00:00.000Z',
      '2026-07-19T23:00:00.000Z',
    ]);
  });
  it('does not schedule inactive or out-of-treatment dates', () => {
    expect(medicationTimesForDate(medication, '2026-07-26', 180)).toEqual([]);
    expect(medicationTimesForDate({ ...medication, active: false }, '2026-07-19', 180)).toEqual([]);
  });
});

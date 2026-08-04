import { approximateAgeFromBirthdate, approximateBirthdateFromAge } from './birthdate';

describe('approximateBirthdateFromAge', () => {
  it('stores approximate age as one estimated birthdate', () => {
    expect(approximateBirthdateFromAge(4, new Date('2026-07-19T12:00:00.000Z'))).toBe('2022-07-19');
  });

  it('recovers an approximate age for editing', () => {
    expect(approximateAgeFromBirthdate('2022-07-19', new Date('2026-07-19T12:00:00.000Z'))).toBe(4);
  });

  it('rejects invalid ages', () => {
    expect(() => approximateBirthdateFromAge(-1)).toThrow('invalid approximate age');
    expect(() => approximateBirthdateFromAge(51)).toThrow('invalid approximate age');
  });
});

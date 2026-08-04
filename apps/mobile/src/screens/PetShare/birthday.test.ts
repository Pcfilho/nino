import { isBirthdayOn } from './birthday';

describe('isBirthdayOn', () => {
  it('reconhece o aniversário pelo mês e dia', () => {
    expect(isBirthdayOn('2020-07-20', new Date(2026, 6, 20))).toBe(true);
  });

  it('não libera o card fora da data ou sem nascimento', () => {
    expect(isBirthdayOn('2020-07-19', new Date(2026, 6, 20))).toBe(false);
    expect(isBirthdayOn(null, new Date(2026, 6, 20))).toBe(false);
  });
});

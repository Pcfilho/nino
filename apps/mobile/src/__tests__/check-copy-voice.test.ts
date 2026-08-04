import { findForbiddenDashes } from '../../scripts/check-copy-voice';

describe('copy voice guard', () => {
  it.each(['Cuido do seu pet — e faço o cartoon', 'Espere um pouco – tente de novo'])(
    'rejects rhetorical dash in %s',
    (copy) => {
      expect(findForbiddenDashes(copy)).toHaveLength(1);
    }
  );

  it('accepts copy without rhetorical dashes', () => {
    expect(findForbiddenDashes('Cuido do seu pet. Também faço o cartoon.')).toEqual([]);
  });

  it('accepts en dash used as a numeric interval', () => {
    expect(findForbiddenDashes('Reforço em 2–4 semanas.')).toEqual([]);
    expect(findForbiddenDashes('Faixa: {{minKg}}–{{maxKg}} kg.')).toEqual([]);
  });

  it('rejects en dash between nonnumeric placeholders', () => {
    expect(findForbiddenDashes('{{name}}–{{species}}')).toHaveLength(1);
  });
});

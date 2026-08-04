import { cn } from './cn';

describe('cn', () => {
  it('junta classes condicionais', () => {
    expect(cn('p-2', false && 'hidden', 'm-1')).toBe('p-2 m-1');
  });
  it('faz merge de conflito do tailwind (última vence)', () => {
    expect(cn('text-sm', 'text-lg')).toBe('text-lg');
  });
});

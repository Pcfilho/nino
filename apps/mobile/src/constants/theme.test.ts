import { colors } from './theme';
import tokens from './tokens.js';

describe('design tokens', () => {
  it('tema deriva da fonte única (tokens.js)', () => {
    expect(colors).toBe(tokens.colors);
    expect(colors.background).toBe('#FBF7F2'); // Papel · "Aconchego Morno"
  });
});
